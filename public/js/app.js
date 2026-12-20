'use strict';

(() => {
  const API = window.FoodBridgeAPI;
  const V = window.FoodBridgeViews;
  const appEl = document.getElementById('app');
  const navActionsEl = document.getElementById('navActions');
  const navDashboardLink = document.getElementById('navDashboardLink');
  const modalBackdrop = document.getElementById('modalBackdrop');
  const modalPanel = document.getElementById('modalPanel');
  const toastStack = document.getElementById('toastStack');
  const navLinksEl = document.getElementById('navLinks');
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');

  const state = {
    user: null,
    route: 'home',
    filters: { q: '', category: 'All', neighborhood: 'All', dietary: 'All', sort: 'expiry', urgent: '' }
  };

  function toast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    toastStack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function openModal(html) {
    modalPanel.innerHTML = html;
    modalBackdrop.classList.remove('hidden');
    const closeBtn = modalPanel.querySelector('[data-close-modal]');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
  }

  function closeModal() {
    modalBackdrop.classList.add('hidden');
    modalPanel.innerHTML = '';
  }

  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalBackdrop.classList.contains('hidden')) closeModal();
  });

  mobileMenuBtn.addEventListener('click', () => {
    const isOpen = navLinksEl.classList.toggle('open');
    mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
  });

  function renderNavAuth() {
    if (state.user) {
      const initials = state.user.name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
      navDashboardLink.classList.remove('hidden');
      navActionsEl.innerHTML = `
        <a href="#dashboard" data-nav="dashboard" class="user-pill" title="Open Dashboard">
          <span class="user-avatar">${V.esc(initials)}</span>
          <span class="user-meta">
            <strong>${V.esc(state.user.name)}</strong>
            <span>${V.esc(state.user.role)}</span>
          </span>
        </a>
        <button class="btn btn-outline btn-sm" id="logoutBtn">Log Out</button>
      `;
      document.getElementById('logoutBtn').addEventListener('click', async () => {
        await API.logout();
        state.user = null;
        renderNavAuth();
        toast('You have been signed out.');
        navigate('home');
      });
    } else {
      navDashboardLink.classList.add('hidden');
      navActionsEl.innerHTML = `
        <button class="btn btn-outline btn-sm" id="openAuthBtn">Sign In</button>
        <button class="btn btn-primary btn-sm" id="openRegisterBtn">Join Free</button>
      `;
      document.getElementById('openAuthBtn').addEventListener('click', () => openAuthModal('login'));
      document.getElementById('openRegisterBtn').addEventListener('click', () => openAuthModal('register'));
    }
  }

  function updateActiveNav(route) {
    document.querySelectorAll('[data-nav]').forEach((el) => {
      if (el.classList.contains('nav-link')) {
        el.classList.toggle('active', el.getAttribute('data-nav') === route);
      }
    });
    navLinksEl.classList.remove('open');
  }

  async function openAuthModal(defaultTab = 'login') {
    let demoAccounts = [];
    try {
      const d = await API.getDemoAccounts();
      demoAccounts = d.accounts || [];
    } catch {}

    const renderTab = (tab) => {
      openModal(`
        <div class="modal-header">
          <div>
            <h2>${tab === 'login' ? 'Sign in to FoodBridge' : 'Create a Free Account'}</h2>
            <p style="margin:0.2rem 0 0;font-size:0.84rem;color:var(--ink-muted)">
              ${tab === 'login' ? 'Coordinate surplus food pickups and track SDG 12 impact.' : 'Join as a food donor, verified NGO/shelter, or volunteer rider.'}
            </p>
          </div>
          <button class="modal-close" data-close-modal aria-label="Close">×</button>
        </div>
        <div class="modal-body">
          <div class="tab-switch">
            <button type="button" class="tab-btn ${tab === 'login' ? 'active' : ''}" data-auth-tab="login">Sign In</button>
            <button type="button" class="tab-btn ${tab === 'register' ? 'active' : ''}" data-auth-tab="register">Register</button>
          </div>
          <div id="authError" class="alert alert-error hidden"></div>
          ${
            tab === 'login'
              ? `<form id="loginForm" class="form-grid" style="grid-template-columns:1fr">
                   <div class="field">
                     <label for="loginEmail">Email Address</label>
                     <input class="input" id="loginEmail" type="email" required placeholder="you@organization.org" />
                   </div>
                   <div class="field">
                     <label for="loginPassword">Password</label>
                     <input class="input" id="loginPassword" type="password" required placeholder="••••••••" />
                   </div>
                   <button type="submit" class="btn btn-primary" style="width:100%">Sign In</button>
                 </form>
                 <div style="margin-top:1.2rem;padding-top:1rem;border-top:1px solid var(--border)">
                   <div style="font-size:0.78rem;font-weight:700;color:var(--ink-subtle);text-transform:uppercase;letter-spacing:0.05em">
                     Instant Demo Accounts (Password: Demo@123)
                   </div>
                   <div class="demo-grid">
                     ${demoAccounts
                       .map(
                         (a) => `
                         <button type="button" class="demo-btn" data-demo-email="${V.esc(a.email)}">
                           <strong>${V.esc(a.label)}</strong>
                           <span>${V.esc(a.email)}</span>
                         </button>`
                       )
                       .join('')}
                   </div>
                 </div>`
              : `<form id="registerForm" class="form-grid">
                   <div class="field">
                     <label for="regName">Full Name *</label>
                     <input class="input" id="regName" required placeholder="e.g., Arjun Patel" />
                   </div>
                   <div class="field">
                     <label for="regRole">I am joining as *</label>
                     <select class="select" id="regRole">
                       <option value="donor">Food Donor (Restaurant / Bakery / Household)</option>
                       <option value="recipient">Recipient (NGO / Shelter / Kitchen)</option>
                       <option value="volunteer">Volunteer Rider</option>
                     </select>
                   </div>
                   <div class="field full">
                     <label for="regOrg">Organization / Household Name *</label>
                     <input class="input" id="regOrg" required placeholder="e.g., Sunrise Bakery or Seva Foundation" />
                   </div>
                   <div class="field">
                     <label for="regEmail">Email Address *</label>
                     <input class="input" id="regEmail" type="email" required placeholder="name@org.org" />
                   </div>
                   <div class="field">
                     <label for="regHood">Neighborhood *</label>
                     <input class="input" id="regHood" required placeholder="e.g., Koramangala" />
                   </div>
                   <div class="field">
                     <label for="regPhone">Phone (Optional)</label>
                     <input class="input" id="regPhone" placeholder="+91 98xxx xxxxx" />
                   </div>
                   <div class="field">
                     <label for="regPassword">Password (min 6 chars) *</label>
                     <input class="input" id="regPassword" type="password" minlength="6" required placeholder="Create password" />
                   </div>
                   <div class="field full">
                     <button type="submit" class="btn btn-primary" style="width:100%">Create Account</button>
                   </div>
                 </form>`
          }
        </div>
      `);

      modalPanel.querySelectorAll('[data-auth-tab]').forEach((btn) => {
        btn.addEventListener('click', () => renderTab(btn.getAttribute('data-auth-tab')));
      });

      const showError = (msg) => {
        const errEl = document.getElementById('authError');
        errEl.textContent = msg;
        errEl.classList.remove('hidden');
      };

      if (tab === 'login') {
        const loginForm = document.getElementById('loginForm');
        const submitLogin = async (email, password) => {
          try {
            const res = await API.login({ email, password });
            state.user = res.user;
            renderNavAuth();
            closeModal();
            toast(`Welcome back, ${state.user.name}!`);
            if (state.route === 'post' || state.route === 'dashboard') {
              renderRoute(state.route);
            } else {
              navigate('dashboard');
            }
          } catch (err) {
            showError(err.message);
          }
        };

        loginForm.addEventListener('submit', (e) => {
          e.preventDefault();
          submitLogin(
            document.getElementById('loginEmail').value.trim(),
            document.getElementById('loginPassword').value
          );
        });

        modalPanel.querySelectorAll('[data-demo-email]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const email = btn.getAttribute('data-demo-email');
            submitLogin(email, 'Demo@123');
          });
        });
      } else {
        document.getElementById('registerForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            const res = await API.register({
              name: document.getElementById('regName').value,
              role: document.getElementById('regRole').value,
              org_name: document.getElementById('regOrg').value,
              email: document.getElementById('regEmail').value,
              neighborhood: document.getElementById('regHood').value,
              phone: document.getElementById('regPhone').value,
              password: document.getElementById('regPassword').value
            });
            state.user = res.user;
            renderNavAuth();
            closeModal();
            toast(`Welcome to FoodBridge, ${state.user.org_name}!`);
            navigate('dashboard');
          } catch (err) {
            showError(err.message);
          }
        });
      }
    };

    renderTab(defaultTab);
  }

  async function openListingModal(id) {
    try {
      const { listing: l } = await API.getListing(id);
      const time = V.formatTimeLeft(l.expires_at);
      const canClaim = state.user && ['recipient', 'admin'].includes(state.user.role) && l.status === 'available';

      openModal(`
        <div class="modal-header">
          <div>
            <span class="badge ${l.status === 'available' ? time.cls : `badge-${l.status}`}" style="margin-bottom:0.45rem">
              ${l.status === 'available' ? `⏱ ${V.esc(time.text)}` : V.esc(V.formatStatusLabel(l.status))}
            </span>
            <h2>${V.esc(l.title)}</h2>
            <p style="margin:0.2rem 0 0;font-size:0.84rem;color:var(--primary-mid);font-weight:700">
              ${V.esc(l.donor_org)} ${l.donor_verified ? '✓ Verified Donor' : ''} · ${V.esc(l.category)}
            </p>
          </div>
          <button class="modal-close" data-close-modal aria-label="Close">×</button>
        </div>
        <div class="modal-body">
          <p style="margin:0 0 1rem;color:var(--ink-muted)">${V.esc(l.description)}</p>
          <div class="card-metrics" style="margin-bottom:1rem">
            <div class="card-metric"><strong>${V.esc(l.servings)}</strong><span>Meals</span></div>
            <div class="card-metric"><strong>${V.esc(l.quantity_kg)} kg</strong><span>Weight</span></div>
            <div class="card-metric"><strong>${V.esc(l.co2e_kg)} kg</strong><span>CO₂e Avoided</span></div>
          </div>

          <div style="display:grid;gap:0.55rem;font-size:0.88rem;margin-bottom:1rem;background:var(--bg);padding:0.9rem;border-radius:var(--radius-sm);border:1px solid var(--border)">
            <div><strong>Pickup Location:</strong> ${V.esc(l.pickup_address)}, ${V.esc(l.neighborhood)}</div>
            <div><strong>Instructions:</strong> ${V.esc(l.pickup_instructions || 'Coordinate with donor upon arrival.')}</div>
            <div><strong>Dietary:</strong> ${V.esc((l.dietary_tags || []).join(', ') || 'General')}</div>
            <div><strong>Allergens:</strong> ${V.esc((l.allergens || []).join(', ') || 'None declared')}</div>
            <div><strong>Water Footprint Saved:</strong> ${Number(l.water_liters).toLocaleString()} L</div>
          </div>

          <div id="claimError" class="alert alert-error hidden"></div>

          ${
            l.claim
              ? `<div class="alert alert-info">
                   <strong>Claim Status: ${V.esc(V.formatStatusLabel(l.claim.status))}</strong><br/>
                   Pickup Verification Code: <span class="pickup-code">${V.esc(l.claim.pickup_code)}</span><br/>
                   <small>Recipient: ${V.esc(l.claim.recipient_org || '')}${l.claim.volunteer_name ? ` · Volunteer: ${V.esc(l.claim.volunteer_name)}` : ''}</small>
                 </div>`
              : l.status === 'available'
              ? canClaim
                ? `<form id="claimForm">
                     <div class="field" style="margin-bottom:0.85rem">
                       <label for="claimNote">Pickup Note (ETA / Need volunteer rider?)</label>
                       <input class="input" id="claimNote" placeholder="e.g., Collecting at 6:30 PM with thermal crate." />
                     </div>
                     <button type="submit" class="btn btn-primary" style="width:100%">Confirm Claim &amp; Generate Pickup Code</button>
                   </form>`
                : `<div class="alert alert-info">
                     ${
                       !state.user
                         ? 'Sign in with an <strong>NGO / Recipient</strong> account to claim this surplus food batch.'
                         : `Signed in as <strong>${V.esc(state.user.role)}</strong>. Switch to an NGO / Recipient account to claim surplus batches.`
                     }
                     ${!state.user ? `<button class="btn btn-primary btn-sm" style="margin-left:0.5rem" id="modalSignInBtn">Sign In</button>` : ''}
                   </div>`
              : ''
          }
        </div>
      `);

      const modalSignInBtn = document.getElementById('modalSignInBtn');
      if (modalSignInBtn) {
        modalSignInBtn.addEventListener('click', () => openAuthModal('login'));
      }

      const claimForm = document.getElementById('claimForm');
      if (claimForm) {
        claimForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            const note = document.getElementById('claimNote').value;
            const res = await API.claimListing(l.id, { pickup_note: note });
            toast(`Claimed! Pickup code: ${res.claim.pickup_code}`);
            closeModal();
            navigate('dashboard');
          } catch (err) {
            const el = document.getElementById('claimError');
            el.textContent = err.message;
            el.classList.remove('hidden');
          }
        });
      }
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function wireListingCards() {
    appEl.querySelectorAll('[data-open-listing]').forEach((btn) => {
      btn.addEventListener('click', () => openListingModal(btn.getAttribute('data-open-listing')));
    });
  }

  function wirePostForm() {
    const form = document.getElementById('postListingForm');
    if (!form) return;

    const catEl = document.getElementById('plCategory');
    const kgEl = document.getElementById('plWeight');
    const servEl = document.getElementById('plServings');
    const expEl = document.getElementById('plExpiry');

    const updatePreview = () => {
      const cat = catEl.value;
      const kg = Number(kgEl.value) || 0;
      const meals = Number(servEl.value) || 0;
      const co2 = Math.round(kg * (V.CO2E_MAP[cat] || 1.8) * 10) / 10;
      const water = Math.round(kg * (V.WATER_MAP[cat] || 1200));
      document.getElementById('prevMeals').textContent = meals.toLocaleString();
      document.getElementById('prevKg').textContent = `${kg.toFixed(1)} kg`;
      document.getElementById('prevCo2').textContent = `${co2.toFixed(1)} kg`;
      document.getElementById('prevWater').textContent = `${water.toLocaleString()} L`;
    };
    catEl.addEventListener('change', updatePreview);
    kgEl.addEventListener('input', updatePreview);
    servEl.addEventListener('input', updatePreview);
    updatePreview();

    form.querySelectorAll('[data-expiry-hrs]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hrs = Number(btn.getAttribute('data-expiry-hrs'));
        const d = new Date(Date.now() + hrs * 3600000);
        expEl.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      });
    });

    const signBtn = appEl.querySelector('[data-open-auth]');
    if (signBtn) signBtn.addEventListener('click', () => openAuthModal('login'));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const dietary = [...form.querySelectorAll('input[name="dietary"]:checked')].map((i) => i.value);
        const allergens = [...form.querySelectorAll('input[name="allergens"]:checked')].map((i) => i.value);
        const payload = {
          title: document.getElementById('plTitle').value,
          category: catEl.value,
          neighborhood: document.getElementById('plNeighborhood').value,
          quantity_kg: Number(kgEl.value),
          servings: Number(servEl.value),
          description: document.getElementById('plDescription').value,
          pickup_address: document.getElementById('plAddress').value,
          pickup_instructions: document.getElementById('plInstructions').value,
          expires_at: new Date(expEl.value).toISOString(),
          dietary_tags: dietary,
          allergens
        };
        await API.createListing(payload);
        toast('Surplus food listing published!');
        navigate('dashboard');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  function wireMarketplace() {
    const form = document.getElementById('filterForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        state.filters.q = document.getElementById('filterQuery').value.trim();
        state.filters.category = document.getElementById('filterCategory').value;
        state.filters.neighborhood = document.getElementById('filterNeighborhood').value;
        state.filters.sort = document.getElementById('filterSort').value;
        renderRoute('marketplace');
      });
      ['filterCategory', 'filterNeighborhood', 'filterSort'].forEach((id) => {
        document.getElementById(id).addEventListener('change', () => {
          form.dispatchEvent(new Event('submit'));
        });
      });
    }

    const urgentBtn = appEl.querySelector('[data-toggle-urgent]');
    if (urgentBtn) {
      urgentBtn.addEventListener('click', () => {
        state.filters.urgent = state.filters.urgent === '1' ? '' : '1';
        renderRoute('marketplace');
      });
    }

    appEl.querySelectorAll('[data-dietary-chip]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const val = chip.getAttribute('data-dietary-chip');
        state.filters.dietary = state.filters.dietary === val ? 'All' : val;
        renderRoute('marketplace');
      });
    });

    const resetBtn = document.getElementById('resetFiltersBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state.filters = { q: '', category: 'All', neighborhood: 'All', dietary: 'All', sort: 'expiry', urgent: '' };
        renderRoute('marketplace');
      });
    }
  }

  function wireDashboard() {
    appEl.querySelectorAll('[data-claim-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-claim-action');
        const action = btn.getAttribute('data-action');
        try {
          await API.claimAction(id, action);
          toast(`Rescue status updated (${action}).`);
          renderRoute('dashboard');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    appEl.querySelectorAll('[data-delete-listing]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-delete-listing');
        try {
          await API.deleteListing(id);
          toast('Listing removed.');
          renderRoute('dashboard');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  async function renderRoute(route) {
    state.route = route;
    closeModal();
    updateActiveNav(route);
    appEl.innerHTML = `<div class="container" style="padding:3rem 0;color:var(--ink-muted)">Loading...</div>`;

    try {
      if (route === 'home') {
        const [impact, listingsRes] = await Promise.all([
          API.getImpact(),
          API.getListings({ status: 'available', sort: 'expiry' })
        ]);
        appEl.innerHTML = V.renderHome(impact, listingsRes.listings);
        wireListingCards();
      } else if (route === 'marketplace') {
        const data = await API.getListings({ ...state.filters, status: 'available' });
        appEl.innerHTML = V.renderMarketplace(data, state.filters);
        wireMarketplace();
        wireListingCards();
      } else if (route === 'post') {
        appEl.innerHTML = V.renderPostForm(state.user);
        wirePostForm();
      } else if (route === 'dashboard') {
        if (!state.user) {
          openAuthModal('login');
          appEl.innerHTML = `<div class="container" style="padding:4rem 0"><div class="empty-state"><h2>Sign in to access your Dashboard</h2><p>View your active pickups, posted batches, and personal impact metrics.</p><button class="btn btn-primary" id="dashSignBtn">Sign In</button></div></div>`;
          document.getElementById('dashSignBtn').addEventListener('click', () => openAuthModal('login'));
          return;
        }
        const data = await API.getDashboard();
        appEl.innerHTML = V.renderDashboard(data);
        wireDashboard();
      } else if (route === 'impact') {
        const data = await API.getImpact();
        appEl.innerHTML = V.renderImpact(data);
      } else if (route === 'guidelines') {
        appEl.innerHTML = V.renderGuidelines();
      } else {
        return renderRoute('home');
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (err) {
      appEl.innerHTML = `<div class="container" style="padding:3rem 0"><div class="alert alert-error">${V.esc(err.message)}</div></div>`;
    }
  }

  function navigate(route) {
    window.location.hash = `#${route}`;
  }

  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-nav]');
    if (!link) return;
    e.preventDefault();
    const target = link.getAttribute('data-nav');
    if (window.location.hash === `#${target}`) {
      renderRoute(target);
    } else {
      navigate(target);
    }
  });

  window.addEventListener('hashchange', () => {
    const route = window.location.hash.replace('#', '').split('?')[0] || 'home';
    renderRoute(route);
  });

  async function init() {
    try {
      const me = await API.getMe();
      state.user = me.user;
    } catch {}
    renderNavAuth();
    const initialRoute = window.location.hash.replace('#', '').split('?')[0] || 'home';
    renderRoute(initialRoute);
  }

  init();
})();
