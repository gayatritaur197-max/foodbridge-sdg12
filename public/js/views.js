'use strict';

window.FoodBridgeViews = (() => {
  const esc = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const CATEGORIES = [
    'Cooked Meals',
    'Bakery & Bread',
    'Fresh Produce',
    'Dairy & Refrigerated',
    'Packaged Goods',
    'Pantry & Groceries'
  ];

  const DIETARY = ['Vegetarian', 'Vegan', 'Halal', 'Gluten-Free', 'Nut-Free', 'Dairy-Free'];
  const ALLERGENS = ['Gluten', 'Dairy', 'Nuts', 'Soy', 'Eggs', 'Shellfish', 'None'];

  const CO2E_MAP = {
    'Cooked Meals': 2.8,
    'Bakery & Bread': 1.4,
    'Fresh Produce': 0.9,
    'Dairy & Refrigerated': 3.5,
    'Packaged Goods': 1.6,
    'Pantry & Groceries': 1.2
  };
  const WATER_MAP = {
    'Cooked Meals': 1850,
    'Bakery & Bread': 1100,
    'Fresh Produce': 650,
    'Dairy & Refrigerated': 2600,
    'Packaged Goods': 950,
    'Pantry & Groceries': 1200
  };

  function catStyle(category) {
    switch (category) {
      case 'Cooked Meals':
        return {
          cls: 'cat-cooked',
          svg: `<svg width="78" height="72" viewBox="0 0 80 72" fill="none">
            <ellipse cx="40" cy="48" rx="28" ry="12" fill="#C9641B" fill-opacity="0.24"/>
            <path d="M14 42C14 50 25 56 40 56C55 56 66 50 66 42H14Z" fill="#C9641B" fill-opacity="0.72"/>
            <path d="M18 42C18 30 28 24 40 24C52 24 62 30 62 42" fill="#E99754" fill-opacity="0.75"/>
            <circle cx="40" cy="21" r="4" fill="#9A430D"/>
            <path d="M30 16C28 12 31 9 30 6M40 14C38 10 41 7 40 4M50 16C48 12 51 9 50 6" stroke="#9A430D" stroke-width="2" stroke-linecap="round" stroke-opacity="0.5"/>
          </svg>`
        };
      case 'Bakery & Bread':
        return {
          cls: 'cat-bakery',
          svg: `<svg width="78" height="72" viewBox="0 0 80 72" fill="none">
            <ellipse cx="40" cy="44" rx="28" ry="16" fill="#B47228" fill-opacity="0.65"/>
            <path d="M25 32L32 42M38 29L44 41M51 32L56 42" stroke="#FAF0D8" stroke-width="2.6" stroke-linecap="round"/>
            <ellipse cx="40" cy="54" rx="26" ry="7" fill="#7D4A10" fill-opacity="0.18"/>
          </svg>`
        };
      case 'Fresh Produce':
        return {
          cls: 'cat-produce',
          svg: `<svg width="78" height="72" viewBox="0 0 80 72" fill="none">
            <circle cx="32" cy="44" r="15" fill="#2D6A4F" fill-opacity="0.72"/>
            <circle cx="51" cy="47" r="12" fill="#52B788" fill-opacity="0.82"/>
            <path d="M32 29C32 21 38 15 47 15C47 23 40 29 32 29Z" fill="#1B4332" fill-opacity="0.7"/>
            <path d="M51 35C51 28 57 24 63 24C63 31 58 35 51 35Z" fill="#2D6A4F" fill-opacity="0.7"/>
          </svg>`
        };
      case 'Dairy & Refrigerated':
        return {
          cls: 'cat-dairy',
          svg: `<svg width="78" height="72" viewBox="0 0 80 72" fill="none">
            <rect x="24" y="24" width="24" height="34" rx="4" fill="#2B6CB0" fill-opacity="0.58"/>
            <path d="M24 24L32 14H40L48 24H24Z" fill="#63B3ED" fill-opacity="0.85"/>
            <circle cx="56" cy="46" r="11" fill="#FFFFFF" fill-opacity="0.8" stroke="#2B6CB0" stroke-opacity="0.4" stroke-width="2"/>
            <rect x="29" y="34" width="14" height="8" rx="2" fill="#FFFFFF" fill-opacity="0.75"/>
          </svg>`
        };
      case 'Packaged Goods':
        return {
          cls: 'cat-packaged',
          svg: `<svg width="78" height="72" viewBox="0 0 80 72" fill="none">
            <rect x="20" y="26" width="38" height="30" rx="5" fill="#6B46C1" fill-opacity="0.45"/>
            <path d="M20 26L28 16H50L58 26H20Z" fill="#805AD5" fill-opacity="0.62"/>
            <rect x="33" y="26" width="12" height="12" fill="#FFFFFF" fill-opacity="0.7"/>
            <path d="M26 46H52" stroke="#FFFFFF" stroke-width="2.5" stroke-opacity="0.65" stroke-linecap="round"/>
          </svg>`
        };
      default:
        return {
          cls: 'cat-pantry',
          svg: `<svg width="78" height="72" viewBox="0 0 80 72" fill="none">
            <rect x="22" y="26" width="22" height="32" rx="6" fill="#5A7247" fill-opacity="0.62"/>
            <rect x="25" y="18" width="16" height="8" rx="3" fill="#3F5230" fill-opacity="0.72"/>
            <rect x="48" y="34" width="16" height="24" rx="5" fill="#8EA66B" fill-opacity="0.75"/>
            <rect x="50" y="28" width="12" height="6" rx="2" fill="#5A7247" fill-opacity="0.72"/>
          </svg>`
        };
    }
  }

  function formatTimeLeft(iso) {
    const diffMs = new Date(iso).getTime() - Date.now();
    if (diffMs <= 0) return { text: 'Expired', cls: 'badge-urgent' };
    const mins = Math.round(diffMs / 60000);
    if (mins < 60) return { text: `${mins}m left`, cls: 'badge-urgent' };
    const hrs = Math.round((diffMs / 3600000) * 10) / 10;
    if (hrs < 4) return { text: `${hrs}h left`, cls: 'badge-urgent' };
    if (hrs < 16) return { text: `${Math.round(hrs)}h left`, cls: 'badge-soon' };
    const days = Math.round(hrs / 24);
    return { text: `${days}d left`, cls: 'badge-fresh' };
  }

  function formatRelDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const diffH = (Date.now() - d.getTime()) / 3600000;
    if (diffH < 1) return `${Math.max(1, Math.round(diffH * 60))}m ago`;
    if (diffH < 24) return `${Math.round(diffH)}h ago`;
    return `${Math.round(diffH / 24)}d ago`;
  }

  function formatStatusLabel(status) {
    const map = {
      available: 'Available',
      claimed: 'Claimed',
      reserved: 'Awaiting Pickup',
      picked_up: 'In Transit',
      in_transit: 'In Transit',
      completed: 'Rescued',
      cancelled: 'Cancelled'
    };
    return map[status] || status;
  }

  function renderListingCard(item) {
    const style = catStyle(item.category);
    const time = formatTimeLeft(item.expires_at);
    const dietaryHtml = (item.dietary_tags || [])
      .slice(0, 3)
      .map((t) => `<span class="tag">${esc(t)}</span>`)
      .join('');
    const allergenNote =
      item.allergens && item.allergens.length && !item.allergens.includes('None')
        ? `<span class="tag tag-allergen">Contains: ${esc(item.allergens.slice(0, 2).join(', '))}</span>`
        : '';

    return `
      <article class="listing-card">
        <div class="card-banner ${style.cls}">
          <div class="card-banner-top">
            <span class="badge ${item.status === 'available' ? time.cls : `badge-${item.status}`}">
              ${item.status === 'available' ? `⏱ ${esc(time.text)}` : esc(formatStatusLabel(item.status))}
            </span>
            <span class="badge badge-fresh">${esc(item.neighborhood)}</span>
          </div>
          <span class="card-banner-cat">${esc(item.category)}</span>
          <div class="card-banner-art" aria-hidden="true">${style.svg}</div>
        </div>
        <div class="card-body">
          <div class="card-donor">
            ${esc(item.donor_org)}
            ${item.donor_verified ? '<span title="Verified Partner" aria-label="Verified">✓</span>' : ''}
          </div>
          <h3 class="card-title">${esc(item.title)}</h3>
          <p class="card-desc">${esc(item.description)}</p>
          <div class="card-metrics">
            <div class="card-metric">
              <strong>${esc(item.servings)}</strong>
              <span>Meals</span>
            </div>
            <div class="card-metric">
              <strong>${esc(item.quantity_kg)} kg</strong>
              <span>Weight</span>
            </div>
            <div class="card-metric">
              <strong>${esc(item.co2e_kg)} kg</strong>
              <span>CO₂e Saved</span>
            </div>
          </div>
          <div class="tag-row">
            ${dietaryHtml}
            ${allergenNote}
          </div>
          <div class="card-footer">
            <span class="card-loc">📍 ${esc(item.pickup_address.split(',')[0])}</span>
            <button class="btn btn-primary btn-sm" data-open-listing="${item.id}">
              ${item.status === 'available' ? 'View &amp; Claim' : 'Details'}
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function renderHome(impact, featuredListings) {
    const s = impact.summary;
    return `
      <section class="hero">
        <div class="container hero-grid">
          <div>
            <div class="sdg-pill">
              <span class="sdg-square">12</span>
              UN SDG 12 · Responsible Consumption &amp; Production
            </div>
            <h1>Rescue surplus food before it becomes <span>landfill waste.</span></h1>
            <p class="hero-lead">
              FoodBridge connects restaurants, bakeries, caterers, and organic markets with verified NGOs, night shelters, and volunteer riders in real time — turning edible surplus into nourishing community meals.
            </p>
            <div class="hero-ctas">
              <a href="#marketplace" data-nav="marketplace" class="btn btn-primary btn-lg">Browse Live Surplus →</a>
              <a href="#post" data-nav="post" class="btn btn-outline btn-lg">Donate Surplus Food</a>
            </div>
            <div class="hero-trust">
              <span><strong>${s.donors_count}</strong> verified donors</span>
              <span><strong>${s.recipients_count}</strong> partner NGOs</span>
              <span><strong>${s.volunteers_count}</strong> rescue volunteers</span>
            </div>
          </div>

          <div class="hero-panel">
            <div class="hero-panel-header">
              <span class="live-dot">Live Platform Impact</span>
              <span class="badge badge-available">${s.available_listings} active pickups</span>
            </div>
            <div class="hero-kpi-grid">
              <div class="hero-kpi">
                <div class="hero-kpi-val">${s.total_meals.toLocaleString()}</div>
                <div class="hero-kpi-lbl">Meals Rescued</div>
              </div>
              <div class="hero-kpi warm">
                <div class="hero-kpi-val">${s.total_kg.toLocaleString()} kg</div>
                <div class="hero-kpi-lbl">Food Diverted</div>
              </div>
              <div class="hero-kpi">
                <div class="hero-kpi-val">${s.total_co2e_kg.toLocaleString()} kg</div>
                <div class="hero-kpi-lbl">CO₂e Avoided</div>
              </div>
              <div class="hero-kpi">
                <div class="hero-kpi-val">${Math.round(s.total_water_liters / 1000).toLocaleString()}k L</div>
                <div class="hero-kpi-lbl">Water Footprint Saved</div>
              </div>
            </div>
            <div class="mini-feed">
              ${featuredListings
                .slice(0, 3)
                .map((l) => {
                  const t = formatTimeLeft(l.expires_at);
                  return `
                    <div class="mini-feed-item">
                      <div>
                        <strong>${esc(l.title)}</strong>
                        <small>${esc(l.donor_org)} · ${esc(l.servings)} meals · ${esc(l.neighborhood)}</small>
                      </div>
                      <span class="badge ${t.cls}">${esc(t.text)}</span>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      </section>

      <section class="section section-alt">
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-eyebrow">Simple 3-Step Rescue Workflow</div>
              <h2 class="section-title">How FoodBridge closes the waste gap</h2>
            </div>
          </div>
          <div class="steps-grid">
            <div class="step-card">
              <div class="step-num">01</div>
              <h3>Donors List Surplus</h3>
              <p>Bakeries, restaurants, cafeterias, and markets post safe surplus food in under 60 seconds with quantity, allergens, and pickup deadline. CO₂e and meal equivalents are calculated automatically.</p>
            </div>
            <div class="step-card">
              <div class="step-num">02</div>
              <h3>NGOs Claim &amp; Coordinate</h3>
              <p>Verified community kitchens and shelters filter by dietary needs, distance, and urgency — claiming available batches instantly with a unique pickup verification code.</p>
            </div>
            <div class="step-card">
              <div class="step-num">03</div>
              <h3>Volunteers Deliver &amp; Track</h3>
              <p>Volunteer riders accept open pickups, confirm handoff, and update status to completed — updating live SDG 12 impact analytics and downloadable ESG reports.</p>
            </div>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-eyebrow">Available Right Now</div>
              <h2 class="section-title">Fresh surplus ready for rescue</h2>
              <p class="section-sub">Claimed listings are reserved immediately to prevent duplicate trips and ensure safe, timely distribution.</p>
            </div>
            <a href="#marketplace" data-nav="marketplace" class="btn btn-outline">View All ${s.available_listings} Listings →</a>
          </div>
          <div class="cards-grid">
            ${featuredListings.slice(0, 3).map(renderListingCard).join('')}
          </div>
        </div>
      </section>

      <section class="section section-alt">
        <div class="container">
          <div class="sdg-callout">
            <div class="sdg-badge-large">
              <span>12</span>
              <small>SDG Goal</small>
            </div>
            <div>
              <div class="section-eyebrow" style="color:#8b6214">United Nations Target 12.3</div>
              <h2 class="section-title" style="margin-bottom:0.45rem">Halve global food waste by 2030</h2>
              <p style="margin:0 0 1rem;color:#4a3f2d;max-width:68ch">
                Roughly one-third of food produced globally is lost or wasted while hundreds of millions face food insecurity. Food waste also generates ~8–10% of global greenhouse gas emissions. FoodBridge provides transparent, localized logistics to rescue edible food before it spoils.
              </p>
              <a href="#impact" data-nav="impact" class="btn btn-primary btn-sm">Explore Live Impact Analytics</a>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function renderMarketplace(data, filters) {
    const hoods = ['All', ...(data.neighborhoods || [])];
    return `
      <div class="page-header">
        <div class="container">
          <div class="section-eyebrow">Live Rescue Feed</div>
          <h1>Browse Surplus Food</h1>
          <p>Discover verified, safe surplus food from local restaurants, bakeries, cafeterias, and organic markets ready for community pickup.</p>
        </div>
      </div>

      <section class="container" style="padding-bottom:2.8rem">
        <form class="filter-bar" id="filterForm">
          <input class="input" type="search" id="filterQuery" placeholder="Search food, donor, or neighborhood..." value="${esc(filters.q)}" />
          <select class="select" id="filterCategory">
            <option value="All">All Categories</option>
            ${CATEGORIES.map((c) => `<option value="${esc(c)}" ${filters.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
          <select class="select" id="filterNeighborhood">
            ${hoods.map((h) => `<option value="${esc(h)}" ${filters.neighborhood === h ? 'selected' : ''}>${h === 'All' ? 'All Neighborhoods' : esc(h)}</option>`).join('')}
          </select>
          <select class="select" id="filterSort">
            <option value="expiry" ${filters.sort === 'expiry' ? 'selected' : ''}>Sort: Expiring Soonest</option>
            <option value="servings" ${filters.sort === 'servings' ? 'selected' : ''}>Sort: Most Meals</option>
            <option value="weight" ${filters.sort === 'weight' ? 'selected' : ''}>Sort: Heaviest Load</option>
            <option value="newest" ${filters.sort === 'newest' ? 'selected' : ''}>Sort: Newly Posted</option>
          </select>
          <button type="submit" class="btn btn-primary">Filter</button>
        </form>

        <div class="filter-row-bottom">
          <div class="chip-row">
            <button type="button" class="chip urgent ${filters.urgent === '1' ? 'active' : ''}" data-toggle-urgent>
              ⏱ Expiring &lt; 4 hrs
            </button>
            ${['Vegetarian', 'Vegan', 'Halal', 'Gluten-Free', 'Nut-Free']
              .map(
                (d) =>
                  `<button type="button" class="chip ${filters.dietary === d ? 'active' : ''}" data-dietary-chip="${esc(d)}">${esc(d)}</button>`
              )
              .join('')}
          </div>
          <span style="font-size:0.86rem;color:var(--ink-muted);font-weight:600">
            Showing ${data.total} listing${data.total === 1 ? '' : 's'}
          </span>
        </div>

        ${
          data.listings.length
            ? `<div class="cards-grid">${data.listings.map(renderListingCard).join('')}</div>`
            : `<div class="empty-state">
                 <h3>No matching surplus listings found</h3>
                 <p>Try clearing your filters or check back shortly as new donors post batches throughout the day.</p>
                 <button class="btn btn-outline btn-sm" id="resetFiltersBtn">Reset Filters</button>
               </div>`
        }
      </section>
    `;
  }

  function renderPostForm(user) {
    const canPost = user && ['donor', 'admin'].includes(user.role);
    const defaultExpiry = new Date(Date.now() + 5 * 3600000);
    const localIso = new Date(defaultExpiry.getTime() - defaultExpiry.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

    return `
      <div class="page-header">
        <div class="container">
          <div class="section-eyebrow">Donor Contribution</div>
          <h1>Post Surplus Food Listing</h1>
          <p>List safe, edible surplus food for rapid pickup by verified NGOs and volunteer riders. Environmental savings are computed automatically.</p>
        </div>
      </div>

      <div class="container form-layout">
        <div class="panel">
          ${
            !user
              ? `<div class="alert alert-info">
                   <strong>Sign in required:</strong> Sign in with a <strong>Donor</strong> account (or try the instant demo Donor account <code>donor@foodbridge.org</code>) to publish listings.
                   <button class="btn btn-primary btn-sm" style="margin-left:0.65rem" data-open-auth="login">Sign In Now</button>
                 </div>`
              : !canPost
              ? `<div class="alert alert-warn">
                   You are currently signed in as <strong>${esc(user.role)}</strong> (${esc(user.org_name)}). Only Donor or Admin accounts can publish new surplus food listings.
                 </div>`
              : ''
          }
          <h2>Batch Details</h2>
          <form id="postListingForm">
            <div class="form-grid">
              <div class="field full">
                <label for="plTitle">Listing Title *</label>
                <input class="input" id="plTitle" required minlength="4" placeholder="e.g., Fresh Vegetable Biryani &amp; Raita Catering Trays" />
              </div>

              <div class="field">
                <label for="plCategory">Food Category *</label>
                <select class="select" id="plCategory" required>
                  ${CATEGORIES.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
                </select>
              </div>

              <div class="field">
                <label for="plNeighborhood">Neighborhood *</label>
                <input class="input" id="plNeighborhood" required placeholder="e.g., Indiranagar" value="${esc(user?.neighborhood || 'Indiranagar')}" />
              </div>

              <div class="field">
                <label for="plWeight">Estimated Weight (kg) *</label>
                <input class="input" id="plWeight" type="number" min="0.5" max="500" step="0.5" value="12" required />
              </div>

              <div class="field">
                <label for="plServings">Estimated Servings (Meals) *</label>
                <input class="input" id="plServings" type="number" min="1" max="2000" step="1" value="35" required />
              </div>

              <div class="field full">
                <label for="plDescription">Description &amp; Packaging Notes *</label>
                <textarea class="textarea" id="plDescription" required minlength="10" placeholder="Describe the items, how they are stored/packed, and when they were prepared."></textarea>
              </div>

              <div class="field">
                <label for="plAddress">Pickup Street Address *</label>
                <input class="input" id="plAddress" required placeholder="e.g., 42 12th Main Rd, Near Metro Gate 2" />
              </div>

              <div class="field">
                <label for="plExpiry">Safe Pickup Deadline *</label>
                <input class="input" id="plExpiry" type="datetime-local" required value="${localIso}" />
                <small>Quick preset:
                  <button type="button" class="btn-ghost" style="padding:0 4px;font-size:0.75rem;border:none;cursor:pointer;text-decoration:underline" data-expiry-hrs="3">+3h</button>
                  <button type="button" class="btn-ghost" style="padding:0 4px;font-size:0.75rem;border:none;cursor:pointer;text-decoration:underline" data-expiry-hrs="6">+6h</button>
                  <button type="button" class="btn-ghost" style="padding:0 4px;font-size:0.75rem;border:none;cursor:pointer;text-decoration:underline" data-expiry-hrs="24">+24h</button>
                </small>
              </div>

              <div class="field full">
                <label for="plInstructions">Pickup Instructions</label>
                <input class="input" id="plInstructions" placeholder="e.g., Enter via side dock, ask for Priya, bring insulated bags." />
              </div>

              <div class="field full">
                <label>Dietary Tags</label>
                <div class="check-pills">
                  ${DIETARY.map(
                    (d) =>
                      `<label class="check-pill"><input type="checkbox" name="dietary" value="${esc(d)}" ${d === 'Vegetarian' ? 'checked' : ''} /> ${esc(d)}</label>`
                  ).join('')}
                </div>
              </div>

              <div class="field full">
                <label>Allergen Disclosure</label>
                <div class="check-pills">
                  ${ALLERGENS.map(
                    (a) =>
                      `<label class="check-pill"><input type="checkbox" name="allergens" value="${esc(a)}" /> ${esc(a)}</label>`
                  ).join('')}
                </div>
              </div>

              <div class="field full" style="margin-top:0.5rem">
                <button type="submit" class="btn btn-primary btn-lg" ${canPost ? '' : 'disabled'}>
                  Publish Surplus Listing
                </button>
              </div>
            </div>
          </form>
        </div>

        <aside class="impact-preview-box">
          <h3>Live SDG 12 Impact Estimator</h3>
          <p>Based on category lifecycle emission factors for prevented landfill waste and food production savings.</p>
          <div class="impact-stat-row">
            <span>Meals Provided</span>
            <strong id="prevMeals">35</strong>
          </div>
          <div class="impact-stat-row">
            <span>Landfill Diverted</span>
            <strong id="prevKg">12.0 kg</strong>
          </div>
          <div class="impact-stat-row">
            <span>CO₂e Emissions Avoided</span>
            <strong id="prevCo2">33.6 kg</strong>
          </div>
          <div class="impact-stat-row">
            <span>Water Footprint Saved</span>
            <strong id="prevWater">22,200 L</strong>
          </div>
          <div style="margin-top:1.15rem;font-size:0.78rem;color:#b7e4c7;line-height:1.45">
            ✓ Food safety tip: Only post freshly prepared or sealed items stored safely below 5°C or above 60°C.
          </div>
        </aside>
      </div>
    `;
  }

  function renderDashboard(data) {
    const { user, stats, myListings, myClaims, openVolunteerTasks } = data;
    const roleTitle = {
      donor: 'Donor Operations Dashboard',
      recipient: 'NGO Pickup Dashboard',
      volunteer: 'Volunteer Rescue Dashboard',
      admin: 'Operations Control Dashboard'
    }[user.role];

    const statCards =
      user.role === 'donor' || user.role === 'admin'
        ? [
            { label: 'Total Listings', val: stats.total_posts, sub: `${stats.active_posts} currently available` },
            { label: 'Completed Rescues', val: stats.completed_posts, sub: 'Verified handoffs' },
            { label: 'Meals Rescued', val: stats.meals_rescued, sub: `${stats.kg_rescued} kg food saved`, hi: true },
            { label: 'CO₂e Avoided', val: `${stats.co2e_saved} kg`, sub: 'SDG 12.3 contribution' }
          ]
        : user.role === 'recipient'
        ? [
            { label: 'Total Claims', val: stats.total_claims, sub: `${stats.active_pickups} active pickup(s)` },
            { label: 'Completed Pickups', val: stats.completed_pickups, sub: 'Delivered to community' },
            { label: 'Meals Received', val: stats.meals_rescued, sub: `${stats.kg_rescued} kg food rescued`, hi: true },
            { label: 'CO₂e Avoided', val: `${stats.co2e_saved} kg`, sub: 'Verified impact' }
          ]
        : [
            { label: 'Total Runs', val: stats.total_runs, sub: `${stats.active_runs} active run(s)` },
            { label: 'Completed Runs', val: stats.completed_runs, sub: 'Verified deliveries' },
            { label: 'Meals Delivered', val: stats.meals_rescued, sub: `${stats.kg_rescued} kg transported`, hi: true },
            { label: 'CO₂e Avoided', val: `${stats.co2e_saved} kg`, sub: 'Volunteer impact' }
          ];

    return `
      <div class="page-header">
        <div class="container" style="display:flex;justify-content:space-between;align-items:flex-end;gap:1rem;flex-wrap:wrap">
          <div>
            <div class="section-eyebrow">${esc(user.org_name)} · ${esc(user.role.toUpperCase())}</div>
            <h1>${esc(roleTitle)}</h1>
            <p>Manage active food rescues, pickup verification codes, and track your personal SDG 12 impact.</p>
          </div>
          ${
            ['donor', 'admin'].includes(user.role)
              ? `<a href="#post" data-nav="post" class="btn btn-primary">+ Post Surplus Food</a>`
              : `<a href="#marketplace" data-nav="marketplace" class="btn btn-primary">Browse Available Food</a>`
          }
        </div>
      </div>

      <div class="container" style="padding:1.6rem 0 3rem">
        <div class="kpi-strip">
          ${statCards
            .map(
              (c) => `
              <div class="kpi-card ${c.hi ? 'highlight' : ''}">
                <div class="kpi-card-label">${esc(c.label)}</div>
                <div class="kpi-card-value">${esc(c.val)}</div>
                <div class="kpi-card-sub">${esc(c.sub)}</div>
              </div>`
            )
            .join('')}
        </div>

        ${
          openVolunteerTasks && openVolunteerTasks.length
            ? `<div class="panel" style="margin-bottom:1.4rem">
                 <h3>🚴 Open Delivery Tasks Needing Volunteers (${openVolunteerTasks.length})</h3>
                 <div class="table-wrap">
                   <table>
                     <thead><tr><th>Listing</th><th>From → To</th><th>Load</th><th>Deadline</th><th>Action</th></tr></thead>
                     <tbody>
                       ${openVolunteerTasks
                         .map((t) => {
                           const time = formatTimeLeft(t.expires_at);
                           return `
                             <tr>
                               <td><strong>${esc(t.title)}</strong><br/><small style="color:var(--ink-subtle)">${esc(t.category)}</small></td>
                               <td>${esc(t.donor_org)} → <strong>${esc(t.recipient_org)}</strong><br/><small style="color:var(--ink-subtle)">${esc(t.neighborhood)}</small></td>
                               <td>${esc(t.quantity_kg)} kg (${esc(t.servings)} meals)</td>
                               <td><span class="badge ${time.cls}">${esc(time.text)}</span></td>
                               <td><button class="btn btn-accent btn-sm" data-claim-action="${t.claim_id}" data-action="assign">Accept Run</button></td>
                             </tr>
                           `;
                         })
                         .join('')}
                     </tbody>
                   </table>
                 </div>
               </div>`
            : ''
        }

        ${
          myListings && myListings.length
            ? `<div class="panel" style="margin-bottom:1.4rem">
                 <h3>Posted Surplus Listings</h3>
                 <div class="table-wrap">
                   <table>
                     <thead><tr><th>Listing</th><th>Quantity</th><th>Status</th><th>Partner / Pickup Code</th><th>Actions</th></tr></thead>
                     <tbody>
                       ${myListings
                         .map(
                           (l) => `
                           <tr>
                             <td>
                               <strong>${esc(l.title)}</strong>
                               <br/><small style="color:var(--ink-subtle)">${esc(l.category)} · ${esc(l.neighborhood)}</small>
                             </td>
                             <td>${esc(l.quantity_kg)} kg · ${esc(l.servings)} meals</td>
                             <td><span class="badge badge-${l.status}">${esc(formatStatusLabel(l.status))}</span></td>
                             <td>
                               ${
                                 l.pickup_code
                                   ? `<span class="pickup-code">${esc(l.pickup_code)}</span><br/><small>${esc(l.recipient_org || '')}${l.volunteer_name ? ` · Rider: ${esc(l.volunteer_name)}` : ''}</small>`
                                   : `<small style="color:var(--ink-subtle)">Awaiting NGO claim</small>`
                               }
                             </td>
                             <td style="white-space:nowrap">
                               ${
                                 l.status === 'available'
                                   ? `<button class="btn btn-danger btn-sm" data-delete-listing="${l.id}">Remove</button>`
                                   : l.status === 'claimed'
                                   ? `<button class="btn btn-outline btn-sm" data-claim-action="${l.claim_id}" data-action="pickup">Mark Picked Up</button>`
                                   : l.status === 'picked_up'
                                   ? `<button class="btn btn-primary btn-sm" data-claim-action="${l.claim_id}" data-action="complete">Confirm Complete</button>`
                                   : `<small style="color:var(--primary-mid);font-weight:700">✓ Verified</small>`
                               }
                             </td>
                           </tr>`
                         )
                         .join('')}
                     </tbody>
                   </table>
                 </div>
               </div>`
            : ''
        }

        ${
          myClaims && myClaims.length
            ? `<div class="panel">
                 <h3>${user.role === 'volunteer' ? 'My Assigned Rescue Deliveries' : 'Claimed Surplus Pickups'}</h3>
                 <div class="table-wrap">
                   <table>
                     <thead><tr><th>Food Batch</th><th>Partner</th><th>Pickup Code</th><th>Status</th><th>Actions</th></tr></thead>
                     <tbody>
                       ${myClaims
                         .map(
                           (c) => `
                           <tr>
                             <td>
                               <strong>${esc(c.title)}</strong>
                               <br/><small style="color:var(--ink-subtle)">${esc(c.quantity_kg)} kg · ${esc(c.servings)} meals · ${esc(c.neighborhood)}</small>
                             </td>
                             <td>
                               <strong>${esc(c.donor_org)}</strong>
                               <br/><small style="color:var(--ink-subtle)">${esc(c.recipient_org || (c.volunteer_name ? `Rider: ${c.volunteer_name}` : 'Direct pickup'))}</small>
                             </td>
                             <td><span class="pickup-code">${esc(c.pickup_code)}</span></td>
                             <td><span class="badge badge-${c.claim_status}">${esc(formatStatusLabel(c.claim_status))}</span></td>
                             <td style="white-space:nowrap">
                               ${
                                 c.claim_status === 'reserved'
                                   ? `<button class="btn btn-outline btn-sm" data-claim-action="${c.claim_id}" data-action="pickup">Picked Up</button>
                                      <button class="btn btn-primary btn-sm" data-claim-action="${c.claim_id}" data-action="complete">Complete</button>
                                      ${user.role === 'recipient' || user.role === 'admin' ? `<button class="btn btn-danger btn-sm" data-claim-action="${c.claim_id}" data-action="cancel">Cancel</button>` : ''}`
                                   : c.claim_status === 'in_transit'
                                   ? `<button class="btn btn-primary btn-sm" data-claim-action="${c.claim_id}" data-action="complete">Confirm Delivered</button>`
                                   : `<small style="color:var(--primary-mid);font-weight:700">✓ Completed</small>`
                               }
                             </td>
                           </tr>`
                         )
                         .join('')}
                     </tbody>
                   </table>
                 </div>
               </div>`
            : myListings.length === 0 && (!openVolunteerTasks || openVolunteerTasks.length === 0)
            ? `<div class="empty-state">
                 <h3>No rescue activity yet</h3>
                 <p>Browse available surplus food or post your first batch to start tracking real SDG 12 impact.</p>
               </div>`
            : ''
        }
      </div>
    `;
  }

  function renderImpact(data) {
    const { summary: s, equivalents: eq, byCategory, weeklyTrend, topDonors, topRecipients, recentActivity } = data;
    const maxCatKg = Math.max(...byCategory.map((c) => c.kg), 1);
    const maxWeekMeals = Math.max(...weeklyTrend.map((w) => w.meals), 1);

    return `
      <div class="page-header">
        <div class="container" style="display:flex;justify-content:space-between;align-items:flex-end;gap:1rem;flex-wrap:wrap">
          <div>
            <div class="section-eyebrow">Transparency &amp; ESG Reporting</div>
            <h1>SDG 12 Impact Analytics</h1>
            <p>Real-time metrics computed directly from completed surplus rescues stored in the FoodBridge SQLite database.</p>
          </div>
          <a href="/api/export/rescues.csv" class="btn btn-outline" download>⬇ Export Rescues CSV</a>
        </div>
      </div>

      <div class="container" style="padding:1.6rem 0 3rem">
        <div class="kpi-strip">
          <div class="kpi-card highlight">
            <div class="kpi-card-label">Total Meals Rescued</div>
            <div class="kpi-card-value">${s.total_meals.toLocaleString()}</div>
            <div class="kpi-card-sub">Across ${s.total_rescues} verified handoffs</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card-label">Surplus Food Diverted</div>
            <div class="kpi-card-value">${s.total_kg.toLocaleString()} kg</div>
            <div class="kpi-card-sub">${s.available_kg} kg currently live</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card-label">CO₂e Emissions Avoided</div>
            <div class="kpi-card-value">${s.total_co2e_kg.toLocaleString()} kg</div>
            <div class="kpi-card-sub">Lifecycle factor adjusted</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card-label">Water Footprint Saved</div>
            <div class="kpi-card-value">${Math.round(s.total_water_liters / 1000).toLocaleString()}k L</div>
            <div class="kpi-card-sub">Embedded agricultural water</div>
          </div>
        </div>

        <div class="equiv-grid">
          <div class="equiv-card">
            <div class="equiv-icon">🚗</div>
            <strong>${eq.car_km_avoided.toLocaleString()} km</strong>
            <span>Passenger car driving offset</span>
          </div>
          <div class="equiv-card">
            <div class="equiv-icon">🌳</div>
            <strong>${eq.trees_monthly_offset}</strong>
            <span>Mature trees absorbing CO₂/mo</span>
          </div>
          <div class="equiv-card">
            <div class="equiv-icon">💧</div>
            <strong>${eq.showers_saved.toLocaleString()}</strong>
            <span>Average household showers saved</span>
          </div>
          <div class="equiv-card">
            <div class="equiv-icon">♻️</div>
            <strong>${eq.landfill_methane_diverted_kg} kg</strong>
            <span>Landfill methane prevented</span>
          </div>
        </div>

        <div class="charts-grid">
          <div class="panel">
            <h3>Food Rescued by Category (kg)</h3>
            <div class="bar-chart">
              ${byCategory
                .map(
                  (c) => `
                  <div class="bar-row">
                    <span class="bar-label" title="${esc(c.category)}">${esc(c.category)}</span>
                    <div class="bar-track"><div class="bar-fill" style="width:${Math.max(8, (c.kg / maxCatKg) * 100)}%"></div></div>
                    <span class="bar-val">${esc(c.kg)} kg</span>
                  </div>`
                )
                .join('')}
            </div>
          </div>

          <div class="panel">
            <h3>4-Week Rescue Momentum (Meals)</h3>
            <div class="trend-chart">
              ${weeklyTrend
                .map(
                  (w) => `
                  <div class="trend-col">
                    <span class="trend-val">${w.meals}</span>
                    <div class="trend-bar-wrap">
                      <div class="trend-bar" style="height:${Math.max(8, (w.meals / maxWeekMeals) * 100)}%"></div>
                    </div>
                    <span class="trend-label">${esc(w.label.split(' ')[0] + ' ' + (w.label.split(' ')[1] || ''))}</span>
                  </div>`
                )
                .join('')}
            </div>
          </div>
        </div>

        <div class="charts-grid">
          <div class="panel">
            <h3>Top Contributing Donors</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Organization</th><th>Area</th><th>kg</th><th>Meals</th></tr></thead>
                <tbody>
                  ${topDonors
                    .map(
                      (d) => `
                      <tr>
                        <td><strong>${esc(d.org_name)}</strong></td>
                        <td>${esc(d.neighborhood)}</td>
                        <td>${esc(d.kg)}</td>
                        <td><strong>${esc(d.meals)}</strong></td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="panel">
            <h3>Top Community Kitchens &amp; NGOs</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Organization</th><th>Area</th><th>Pickups</th><th>Meals</th></tr></thead>
                <tbody>
                  ${topRecipients
                    .map(
                      (r) => `
                      <tr>
                        <td><strong>${esc(r.org_name)}</strong></td>
                        <td>${esc(r.neighborhood)}</td>
                        <td>${esc(r.rescues)}</td>
                        <td><strong>${esc(r.meals)}</strong></td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="panel">
          <h3>Recent Rescue Activity Feed</h3>
          <div class="activity-list">
            ${recentActivity
              .map(
                (a) => `
                <div class="activity-item">
                  <span><strong>${esc(a.org_name || 'FoodBridge')}</strong> — ${esc(a.details)}</span>
                  <small>${esc(formatRelDate(a.created_at))}</small>
                </div>`
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderGuidelines() {
    return `
      <div class="page-header">
        <div class="container">
          <div class="section-eyebrow">Standards &amp; Mission</div>
          <h1>Food Safety Guidelines &amp; SDG 12</h1>
          <p>Safe redistribution builds community trust. Every donor, NGO, and volunteer rider commits to these core handling standards.</p>
        </div>
      </div>

      <div class="container" style="padding:1.8rem 0 3rem">
        <div class="sdg-callout" style="margin-bottom:1.6rem">
          <div class="sdg-badge-large">
            <span>12</span>
            <small>SDG Goal</small>
          </div>
          <div>
            <div class="section-eyebrow" style="color:#8b6214">About UN Sustainable Development Goal 12</div>
            <h2 class="section-title" style="margin-bottom:0.45rem">Responsible Consumption and Production</h2>
            <p style="margin:0;color:#4a3f2d">
              Target <strong>12.3</strong> commits nations to halve per capita global food waste at retail and consumer levels by 2030. FoodBridge addresses urban hospitality, bakery, cafeteria, and retail surplus with zero-friction digital matching and transparent environmental accounting.
            </p>
          </div>
        </div>

        <div class="guide-grid">
          <div class="panel">
            <h3>🌡️ Temperature &amp; Freshness Rules</h3>
            <ul style="padding-left:1.2rem;color:var(--ink-muted);margin:0;display:flex;flex-direction:column;gap:0.45rem">
              <li>Hot cooked meals must stay above <strong>60°C (140°F)</strong> or be rapidly chilled below 5°C within 2 hours.</li>
              <li>Dairy and refrigerated batches require insulated cooler bags or ice packs during transport.</li>
              <li>Do not list food that has passed its safety expiry date, shows spoilage, or was left unrefrigerated over 2 hours.</li>
            </ul>
          </div>

          <div class="panel">
            <h3>🏷️ Allergen &amp; Dietary Transparency</h3>
            <ul style="padding-left:1.2rem;color:var(--ink-muted);margin:0;display:flex;flex-direction:column;gap:0.45rem">
              <li>Declare common allergens accurately (Gluten, Dairy, Nuts, Soy, Eggs, Shellfish) on every listing.</li>
              <li>Label vegetarian, vegan, and halal items clearly so shelters can match dietary needs safely.</li>
              <li>Include preparation timestamps on sealed catering trays and grab-and-go boxes.</li>
            </ul>
          </div>

          <div class="panel">
            <h3>📦 Hygienic Packaging &amp; Handoff</h3>
            <ul style="padding-left:1.2rem;color:var(--ink-muted);margin:0;display:flex;flex-direction:column;gap:0.45rem">
              <li>Use clean, covered food-grade trays, paper bags, or sealed compostable containers.</li>
              <li>Always verify the <strong>FoodBridge pickup code (e.g., FB-K4M9)</strong> before releasing food to ensure authorized collection.</li>
              <li>Confirm handoff status in the Dashboard so real-time impact counters remain accurate.</li>
            </ul>
          </div>

          <div class="panel">
            <h3>⚖️ Impact Calculation Methodology</h3>
            <ul style="padding-left:1.2rem;color:var(--ink-muted);margin:0;display:flex;flex-direction:column;gap:0.45rem">
              <li>Category-specific CO₂e factors range from <strong>0.9 kg/kg</strong> (Produce) to <strong>3.5 kg/kg</strong> (Dairy).</li>
              <li>Water footprint factors capture embedded agricultural production water per kilogram saved.</li>
              <li>All completed rescue logs can be exported as CSV directly from the Impact Analytics view.</li>
            </ul>
          </div>
        </div>
      </div>
    `;
  }

  return {
    esc,
    CO2E_MAP,
    WATER_MAP,
    catStyle,
    formatTimeLeft,
    formatStatusLabel,
    renderHome,
    renderMarketplace,
    renderPostForm,
    renderDashboard,
    renderImpact,
    renderGuidelines
  };
})();
