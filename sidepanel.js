/* Visa Policy Checker: side panel UI. */
(() => {
  'use strict';
  const VPC = self.VPC;
  const $ = (id) => document.getElementById(id);

  const DEMO_URL = chrome.runtime.getURL('demo.html');

  let profile = null;
  let lastDetectedKey = null;
  let currentResult = null;
  let currentTrip = null;

  // ---------- storage helpers ----------
  const store = chrome.storage.local;
  async function load(keys) { return store.get(keys); }

  // ---------- tabs / views ----------
  function showView(name) {
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
    document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== `view-${name}`; });
    if (name === 'saved') renderSaved();
  }
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));
  document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => showView(b.dataset.goto)));

  // ---------- static option lists ----------
  function fillOptions() {
    const list = $('airportList');
    for (const [code, [city, cc]] of Object.entries(VPC.AIRPORTS)) {
      const o = document.createElement('option');
      o.value = code;
      o.label = `${city}, ${VPC.countryName(cc)}`;
      list.appendChild(o);
    }
    for (const sel of [$('passportInput'), $('residenceInput')]) {
      const blank = document.createElement('option');
      blank.value = ''; blank.textContent = 'Choose…';
      sel.appendChild(blank);
      for (const [code, name] of VPC.passportOptions()) {
        const o = document.createElement('option');
        o.value = code;
        o.textContent = name;
        sel.appendChild(o);
      }
    }
    const other = document.createElement('option');
    other.value = 'OTHER'; other.textContent = 'Another country';
    $('residenceInput').appendChild(other);

    for (const h of VPC.HELD_OPTIONS) {
      const label = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.value = h.id; cb.name = 'held';
      label.append(cb, document.createTextNode(h.label));
      $('heldList').appendChild(label);
    }
    $('reviewed').textContent = VPC.RULES_REVIEWED;
    $('datasetDate').textContent = VPC.evaluateTrip({ passport: 'US' }, { from: 'JFK', to: 'CDG' }).datasetUpdated || 'unknown date';
  }

  // ---------- profile ----------
  function renderProfileForm() {
    $('passportInput').value = profile ? profile.passport : '';
    $('residenceInput').value = profile ? profile.residence : '';
    document.querySelectorAll('input[name="held"]').forEach((cb) => {
      cb.checked = !!profile && profile.heldVisas.includes(cb.value);
    });
    const ex = profile && profile.example && VPC.EXAMPLE_PROFILES[profile.example];
    const tag = $('personaTag');
    tag.hidden = !ex;
    tag.replaceChildren();
    if (ex) {
      const strong = document.createElement('strong');
      strong.textContent = `Example persona: ${ex.name}`;
      tag.append(strong, document.createTextNode(ex.blurb));
    }
  }

  $('loadNatashaBtn').addEventListener('click', async () => {
    const ex = VPC.EXAMPLE_PROFILES.natasha;
    profile = { ...ex.profile, heldVisas: [...ex.profile.heldVisas], example: 'natasha' };
    await store.set({ profile });
    renderProfileForm();
    runCheck();
  });

  $('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    profile = {
      passport: $('passportInput').value,
      residence: $('residenceInput').value,
      heldVisas: [...document.querySelectorAll('input[name="held"]:checked')].map((cb) => cb.value)
    };
    await store.set({ profile });
    $('profileSaved').hidden = false;
    setTimeout(() => { $('profileSaved').hidden = true; }, 1600);
    runCheck();
  });

  $('deleteAllBtn').addEventListener('click', async () => {
    if (!confirm('Delete your profile and all saved trips from this browser?')) return;
    await store.clear();
    profile = null;
    renderProfileForm();
    runCheck();
    renderSaved();
  });

  // ---------- itinerary detection ----------
  // The detector itself lives in detector.js + content.js, which run inside booking pages
  // and push the route here as you search. This part asks for it and fills the form.
  const ALL_SITES = { origins: ['https://*/*'] };
  let activeTabId = null;
  let allSitesOn = false;

  function siteLabel(hostOrUrl) {
    let host = String(hostOrUrl || '');
    try { host = new URL(host).hostname; } catch (e) { /* already a host name */ }
    host = host.replace(/^www\./, '');
    return host === 'google.com' ? 'Google Flights' : host;
  }

  function setChip(text, found) {
    const chip = $('contextChip');
    chip.textContent = text;
    chip.classList.toggle('found', !!found);
  }

  function applyDetected(route, site) {
    const from = VPC.normalizeCode(route.from);
    const to = VPC.normalizeCode(route.to);
    const via = VPC.normalizeCode(route.via);
    if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) return;
    setChip(`Detected on ${site} from ${route.method || 'the page'}: ${from} → ${to}${via ? ` via ${via}` : ''}`, true);
    // Only overwrite the form when the detected route actually changes,
    // so your manual edits aren't clobbered every time the page updates.
    const key = `${from}-${to}-${via}`;
    if (key !== lastDetectedKey) {
      lastDetectedKey = key;
      $('fromInput').value = from;
      $('toInput').value = to;
      $('viaInput').value = via;
      runCheck();
    }
  }

  async function askTab(tabId) {
    try {
      return await chrome.tabs.sendMessage(tabId, { type: 'get-route' });
    } catch (e) {
      return null; // no detector in that tab
    }
  }

  async function detectFromActiveTab() {
    let tab;
    try {
      [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    } catch (err) {
      setChip('Could not read the current tab.');
      return;
    }
    if (!tab) return;
    activeTabId = tab.id;

    // Chrome only shows the extension the address of sites it is allowed to read.
    if (!tab.url) {
      setChip('This site isn’t on the built-in booking-site list. Enter a route below, or allow all websites.');
      $('allowAllBtn').hidden = allSitesOn;
      return;
    }
    $('allowAllBtn').hidden = true;

    if (tab.url.startsWith(DEMO_URL)) {
      const u = new URL(tab.url);
      const from = u.searchParams.get('from');
      const to = u.searchParams.get('to');
      if (from && to) applyDetected({ from, to, method: 'the search boxes' }, 'the demo booking page');
      else setChip('On the demo booking page: pick a route and it will be detected.');
      return;
    }
    if (!/^https?:/.test(tab.url)) {
      setChip('Open a flight search page, or enter a route below.');
      return;
    }

    const site = siteLabel(tab.url);
    let res = await askTab(tab.id);
    if (!res) {
      // Tabs opened before the extension was installed or reloaded have no detector yet.
      try {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['airports-data.js', 'rules.js', 'detector.js', 'content.js'] });
        res = await askTab(tab.id);
      } catch (err) { /* pages Chrome won't let extensions read, like the Web Store */ }
    }
    if (!res) { setChip(`Couldn’t read ${site}. Enter a route below.`); return; }
    if (!res.route) { setChip(`Watching ${site}. Search for a flight and the route will appear here automatically.`); return; }
    applyDetected(res.route, site);
  }

  // Live updates pushed by the page as you search (content.js, or the demo page).
  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (!msg || msg.type !== 'route-detected' || !msg.route) return;
    const fromDemo = (sender.url || '').startsWith(DEMO_URL);
    if (sender.tab ? sender.tab.id !== activeTabId : !fromDemo) return;
    applyDetected(msg.route, fromDemo ? 'the demo booking page' : siteLabel(msg.page));
  });

  let detectTimer = null;
  function scheduleDetect() {
    clearTimeout(detectTimer);
    detectTimer = setTimeout(detectFromActiveTab, 350);
  }
  chrome.tabs.onActivated.addListener(() => { lastDetectedKey = null; scheduleDetect(); });
  chrome.tabs.onUpdated.addListener((_id, info, tab) => {
    if (tab.active && (info.status === 'complete' || info.url)) scheduleDetect();
  });
  $('rescanBtn').addEventListener('click', () => { lastDetectedKey = null; detectFromActiveTab(); });

  // ---------- website access ----------
  async function renderSiteAccess() {
    allSitesOn = await chrome.permissions.contains(ALL_SITES);
    $('siteAccessText').textContent = allSitesOn
      ? 'All websites (you allowed this).'
      : 'Built-in flight booking and airline sites only.';
    $('siteAccessBtn').textContent = allSitesOn ? 'Limit to booking sites' : 'Allow on all websites';
  }

  // chrome.permissions.request must run straight from the click, so no awaiting before it.
  function requestAllSites() {
    chrome.permissions.request(ALL_SITES).then(async (granted) => {
      await renderSiteAccess();
      if (granted) { lastDetectedKey = null; detectFromActiveTab(); }
    });
  }
  $('allowAllBtn').addEventListener('click', requestAllSites);
  $('siteAccessBtn').addEventListener('click', () => {
    if (!allSitesOn) { requestAllSites(); return; }
    chrome.permissions.remove(ALL_SITES).then(async () => { await renderSiteAccess(); detectFromActiveTab(); });
  });

  // ---------- checking & rendering ----------
  $('tripForm').addEventListener('submit', (e) => { e.preventDefault(); runCheck(); });

  function readTrip() {
    return {
      from: VPC.normalizeCode($('fromInput').value),
      to: VPC.normalizeCode($('toInput').value),
      via: VPC.normalizeCode($('viaInput').value),
      purpose: $('purposeInput').value
    };
  }

  async function runCheck() {
    const trip = readTrip();
    $('needProfile').hidden = !!profile;
    if (!profile || !trip.from || !trip.to) { $('result').hidden = true; return; }
    const { demoOverrides = {} } = await load('demoOverrides');
    currentTrip = trip;
    currentResult = VPC.evaluateTrip(profile, trip, demoOverrides);
    renderResult(trip, currentResult);
  }

  function addRow(dl, term, value) {
    const dt = document.createElement('dt'); dt.textContent = term;
    const dd = document.createElement('dd'); dd.textContent = value;
    dl.append(dt, dd);
  }

  function placeLabel(code) {
    const a = VPC.airportInfo(code);
    return a ? `${a.city} (${code})` : code;
  }

  function renderResult(trip, r) {
    $('result').hidden = false;

    const dl = $('summary');
    dl.replaceChildren();
    const ex = profile.example && VPC.EXAMPLE_PROFILES[profile.example];
    if (ex) addRow(dl, 'Traveler:', `${ex.name} (example)`);
    addRow(dl, 'Route:', `${placeLabel(trip.from)} → ${placeLabel(trip.to)}`);
    addRow(dl, 'Passport:', VPC.passportLabel(profile.passport));
    addRow(dl, 'Residence:', profile.residence === 'OTHER' ? 'Another country' : VPC.countryName(profile.residence));
    addRow(dl, 'Purpose:', trip.purpose);
    if (r.destination && r.destination !== profile.passport) {
      addRow(dl, `${r.destinationName} visa:`, r.heldForDestination ? 'Held' : 'Not yet held');
    }

    const banner = $('banner');
    banner.className = `banner ${r.tone}`;
    const icon = document.createElement('span');
    icon.className = 'icon';
    icon.textContent = { danger: '⚠', warn: '!', ok: '✓', info: 'i', muted: '?' }[r.tone];
    const text = document.createElement('span');
    text.textContent = r.headline;
    banner.replaceChildren(icon, text);

    $('changeAlert').hidden = !r.changeNote;
    $('changeAlert').textContent = r.changeNote ? `Policy update: ${r.changeNote}` : '';

    $('detail').textContent = r.detail;

    // Where this answer came from, so dataset answers never look as solid as checked ones.
    const basis = $('basis');
    basis.className = `basis ${r.basis || 'none'}`;
    basis.hidden = !r.basis;
    basis.textContent = {
      checked: `Hand-checked prototype rule with an official source (reviewed ${r.rulesReviewed}).`,
      dataset: `From the Passport Index dataset (third-party, last updated ${r.datasetUpdated}). Not checked against an official source.`,
      profile: 'Based on your profile and route.'
    }[r.basis] || '';

    const steps = $('steps');
    steps.replaceChildren();
    for (const s of r.steps) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = s.url; a.target = '_blank'; a.rel = 'noopener';
      a.textContent = s.label;
      li.appendChild(a);
      steps.appendChild(li);
    }
    steps.hidden = r.steps.length === 0;

    $('transit').hidden = !r.transitNote;
    $('transit').textContent = r.transitNote || '';

    const src = $('source');
    src.replaceChildren();
    if (r.source) {
      const a = document.createElement('a');
      a.href = r.source.url; a.target = '_blank'; a.rel = 'noopener';
      a.textContent = r.source.label;
      const u = document.createElement('span');
      u.className = 'url';
      u.textContent = r.source.url.replace(/^https:\/\/(www\.)?/, '');
      src.append(a, u);
    }

    $('saveTripBtn').disabled = r.status === 'unknown';
    $('saveTripBtn').textContent = 'Save this trip & follow updates';
  }

  $('saveTripBtn').addEventListener('click', async () => {
    if (!currentResult || !currentTrip) return;
    const { savedTrips = [] } = await load('savedTrips');
    const dup = savedTrips.find((t) => t.from === currentTrip.from && t.to === currentTrip.to && t.via === currentTrip.via);
    if (dup) { $('saveTripBtn').textContent = 'Already saved ✓'; return; }
    savedTrips.push({
      id: Date.now().toString(36),
      ...currentTrip,
      profile: { ...profile },
      snapshot: VPC.snapshotOf(currentResult),
      tone: currentResult.tone,
      savedAt: Date.now(),
      lastChecked: Date.now(),
      change: null
    });
    await store.set({ savedTrips });
    $('saveTripBtn').textContent = 'Saved ✓ (see Saved trips)';
  });

  // ---------- saved trips ----------
  async function renderSaved() {
    const { savedTrips = [] } = await load('savedTrips');
    const list = $('tripList');
    list.replaceChildren();
    $('noTrips').hidden = savedTrips.length > 0;

    const changedCount = savedTrips.filter((t) => t.change).length;
    $('savedBadge').hidden = changedCount === 0;
    $('savedBadge').textContent = changedCount;

    for (const t of savedTrips) {
      const li = document.createElement('li');
      li.className = 'trip' + (t.change ? ' changed' : '');

      const route = document.createElement('div');
      route.className = 'route';
      route.textContent = `${placeLabel(t.from)} → ${placeLabel(t.to)}`;

      const pill = document.createElement('span');
      pill.className = `pill ${t.tone}`;
      pill.textContent = t.snapshot.headline;

      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = `Saved ${new Date(t.savedAt).toLocaleDateString()} · last checked ${new Date(t.lastChecked).toLocaleString()}`;

      li.append(route, pill, meta);

      if (t.change) {
        const alert = document.createElement('div');
        alert.className = 'change-alert';
        alert.textContent = `Changed: ${t.change.note}`;
        li.appendChild(alert);
      }

      const actions = document.createElement('div');
      actions.className = 'actions';
      const open = button('Open', () => {
        $('fromInput').value = t.from; $('toInput').value = t.to; $('viaInput').value = t.via || '';
        $('purposeInput').value = t.purpose;
        showView('check'); runCheck();
      });
      actions.appendChild(open);
      if (t.change) actions.appendChild(button('Mark reviewed', () => markReviewed(t.id)));
      actions.appendChild(button('Delete', () => deleteTrip(t.id)));
      li.appendChild(actions);

      list.appendChild(li);
    }
  }

  function button(label, onClick) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ghost small-btn'; b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  async function markReviewed(id) {
    const { savedTrips = [], demoOverrides = {} } = await load(['savedTrips', 'demoOverrides']);
    const t = savedTrips.find((x) => x.id === id);
    if (!t) return;
    const r = VPC.evaluateTrip(t.profile, t, demoOverrides);
    t.snapshot = VPC.snapshotOf(r);
    t.tone = r.tone;
    t.change = null;
    await store.set({ savedTrips });
  }

  async function deleteTrip(id) {
    const { savedTrips = [] } = await load('savedTrips');
    await store.set({ savedTrips: savedTrips.filter((t) => t.id !== id) });
  }

  $('recheckBtn').addEventListener('click', async () => {
    $('recheckBtn').textContent = 'Checking…';
    await chrome.runtime.sendMessage({ type: 'recheck' });
    $('recheckBtn').textContent = 'Recheck now';
  });

  $('simulateBtn').addEventListener('click', async () => {
    const { savedTrips = [], demoOverrides = {} } = await load(['savedTrips', 'demoOverrides']);
    if (!savedTrips.length) { alert('Save a trip first, then simulate a change.'); return; }
    const versions = { ...(demoOverrides.versions || {}) };
    const notes = { ...(demoOverrides.notes || {}) };
    const today = new Date().toLocaleDateString();
    for (const t of savedTrips) {
      const dest = VPC.airportInfo(t.to);
      if (!dest) continue;
      const D = VPC.DESTINATIONS[dest.country];
      versions[dest.country] = (versions[dest.country] || (D ? D.version : 1)) + 1;
      notes[dest.country] = `(Demo) ${VPC.countryName(dest.country)}'s official entry guidance was updated on ${today}. Re-read the source before you travel.`;
    }
    await store.set({ demoOverrides: { versions, notes } });
    await chrome.runtime.sendMessage({ type: 'recheck' });
    runCheck();
  });

  $('resetDemoBtn').addEventListener('click', async () => {
    await store.remove('demoOverrides');
    const { savedTrips = [] } = await load('savedTrips');
    for (const t of savedTrips) {
      const r = VPC.evaluateTrip(t.profile, t, {});
      t.snapshot = VPC.snapshotOf(r); t.tone = r.tone; t.change = null;
    }
    await store.set({ savedTrips });
    runCheck();
  });

  $('openDemo').addEventListener('click', (e) => {
    e.preventDefault();
    chrome.tabs.create({ url: DEMO_URL });
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.savedTrips) renderSaved();
    if (changes.profile) { profile = changes.profile.newValue || null; renderProfileForm(); runCheck(); }
  });

  // ---------- init ----------
  (async function init() {
    fillOptions();
    ({ profile = null } = await load('profile'));
    renderProfileForm();
    renderSaved();
    await renderSiteAccess();
    $('needProfile').hidden = !!profile;
    if (!profile) showView('profile');
    detectFromActiveTab();
  })();
})();
