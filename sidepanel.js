/* Visa Policy Checker: side panel. The Travelers view is panelTravelers.js. */
(() => {
  'use strict';
  const VPC = self.VPC;
  const VPCTransit = self.VPCTransit;
  const VPCAdvice = self.VPCAdvice;
  const VPCTravelers = self.VPCTravelers;
  const VPCItinerary = self.VPCItinerary;
  const { element, initialOf } = self.VPCPanelTravelers;
  const $ = (id) => document.getElementById(id);

  const PASSPORT_INDEX = {
    label: 'Passport Index',
    url: 'https://www.passportindex.org/travel-visa-checker/'
  };
  const DEMO_URL = chrome.runtime.getURL('demo.html');
  const ALL_SITES = { origins: ['https://*/*'] };
  const MARKS = {
    danger: '!', warn: '?', ok: '✓', info: 'i', muted: '–', start: ''
  };

  const state = { travelers: [], activeId: null };
  let done = {}; // checklist items ticked off, by item key
  let lastDetectedKey = null;
  let detectedRoute = null; // the last route read from a page, with its flights
  let currentTrip = null;
  let activeTabId = null;
  let allSitesOn = false;

  const store = chrome.storage.local;

  function activeTraveler() {
    return state.travelers.find((traveler) => traveler.id === state.activeId);
  }

  // ---------- views ----------
  function showView(name) {
    for (const tab of document.querySelectorAll('.tabs button')) {
      if (tab.dataset.view === name) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    }
    for (const view of document.querySelectorAll('.view')) {
      view.hidden = view.id !== `view-${name}`;
    }
    if (name === 'saved') renderSaved();
  }
  for (const tab of document.querySelectorAll('.tabs button')) {
    tab.addEventListener('click', () => showView(tab.dataset.view));
  }
  for (const link of document.querySelectorAll('[data-goto]')) {
    link.addEventListener('click', () => showView(link.dataset.goto));
  }
  $('travelerBtn').addEventListener('click', () => showView('travelers'));

  // ---------- reading the page ----------
  function siteLabel(hostOrUrl) {
    let host = String(hostOrUrl || '');
    try { host = new URL(host).hostname; } catch (e) { /* already a host name */ }
    host = host.replace(/^www\./, '');
    return host === 'google.com' ? 'Google Flights' : host;
  }

  function setLive(text) { $('liveText').textContent = text; }

  function connectionCodes(slice) {
    return slice.slice(0, -1).map((leg) => leg.to);
  }

  function dateOf(slice) {
    return (slice && slice[slice.length - 1].date) || '';
  }

  function applyDetected(route, site) {
    const from = VPC.normalizeCode(route.from);
    const to = VPC.normalizeCode(route.to);
    if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) return;
    setLive(`Reading ${site}`);
    const slices = route.slices || [];
    const stops = slices.length > 0 ? connectionCodes(slices[0]) : [];
    // Only overwrite the form when the detected route actually changes, so
    // edits made by hand stay when the page updates.
    const key = JSON.stringify([from, to, slices, route.incomplete]);
    if (key === lastDetectedKey) return;
    lastDetectedKey = key;
    useRoute({ from, to, stops, slices, incomplete: !!route.incomplete });
  }

  function useRoute(route, date) {
    detectedRoute = route;
    $('fromInput').value = route.from;
    $('toInput').value = route.to;
    $('viaInput').value = route.stops.join(', ');
    $('dateInput').value = dateOf(route.slices[0]) || date || '';
    openForm(false);
    runCheck();
  }

  async function askTab(tabId) {
    try {
      return await chrome.tabs.sendMessage(tabId, { type: 'get-route' });
    } catch (e) {
      return null; // no detector in that tab
    }
  }

  function detectDemo(url) {
    const search = new URL(url).searchParams;
    const route = { from: search.get('from'), to: search.get('to') };
    if (route.from && route.to) applyDetected(route, 'the demo page');
    else setLive('Pick a route on the demo page');
  }

  async function askSite(tab) {
    const answer = await askTab(tab.id);
    if (answer) return answer;
    // Tabs opened before the extension was loaded have no detector yet.
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['airports-data.js', 'territories.js', 'rules.js', 'itinerary.js', 'detector.js',
          'content.js']
      });
    } catch (error) {
      return null; // Chrome keeps extensions out of some pages
    }
    return askTab(tab.id);
  }

  async function detectFromActiveTab() {
    const [tab] =
      await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab) return;
    activeTabId = tab.id;
    // Chrome hides the address of sites the extension may not read.
    $('allowAllBtn').hidden = !!tab.url || allSitesOn;
    if (!tab.url) { setLive('Not reading this site'); return; }
    if (tab.url.startsWith(DEMO_URL)) { detectDemo(tab.url); return; }
    if (!/^https?:/.test(tab.url)) { setLive('Open a flight search'); return; }
    const site = siteLabel(tab.url);
    const answer = await askSite(tab);
    if (!answer) setLive(`Can’t read ${site}`);
    else if (!answer.route) setLive(`Waiting for a search on ${site}`);
    else applyDetected(answer.route, site);
  }

  // Live updates pushed by the page as you search (or by the demo page).
  chrome.runtime.onMessage.addListener((message, sender) => {
    if (!message || message.type !== 'route-detected' || !message.route) return;
    const fromDemo = (sender.url || '').startsWith(DEMO_URL);
    if (sender.tab ? sender.tab.id !== activeTabId : !fromDemo) return;
    applyDetected(message.route,
      fromDemo ? 'the demo page' : siteLabel(message.page));
  });

  let detectTimer = null;
  function scheduleDetect() {
    clearTimeout(detectTimer);
    detectTimer = setTimeout(detectFromActiveTab, 350);
  }
  function detectAgain() {
    lastDetectedKey = null;
    scheduleDetect();
  }
  chrome.tabs.onActivated.addListener(detectAgain);
  chrome.tabs.onUpdated.addListener((_id, info, tab) => {
    const isNewPage = info.status === 'complete' || !!info.url;
    if (tab.active && isNewPage) scheduleDetect();
  });
  $('rescanBtn').addEventListener('click', detectAgain);

  // ---------- website access ----------
  async function renderSiteAccess() {
    allSitesOn = await chrome.permissions.contains(ALL_SITES);
    $('siteAccessText').textContent = allSitesOn ? 'all websites'
      : 'booking and airline sites';
    $('siteAccessBtn').textContent = allSitesOn ? 'Limit to booking sites'
      : 'Allow all websites';
  }

  // Chrome requires permissions.request to run straight from the click.
  function requestAllSites() {
    chrome.permissions.request(ALL_SITES).then(async (granted) => {
      await renderSiteAccess();
      if (granted) detectAgain();
    });
  }
  $('allowAllBtn').addEventListener('click', requestAllSites);
  $('siteAccessBtn').addEventListener('click', () => {
    if (!allSitesOn) { requestAllSites(); return; }
    chrome.permissions.remove(ALL_SITES).then(async () => {
      await renderSiteAccess();
      detectAgain();
    });
  });

  // ---------- the trip ----------
  function openForm(isOpen) {
    $('tripForm').hidden = !isOpen;
    $('routeBtn').setAttribute('aria-expanded', isOpen);
  }
  $('routeBtn').addEventListener('click', () => openForm($('tripForm').hidden));
  $('tripForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const unknown = unknownPlaces();
    $('placeHint').hidden = unknown.length === 0;
    $('placeHint').textContent =
      `Can’t find ${unknown.join(', ')}. Try a nearby city or the country.`;
    if (unknown.length > 0) return;
    openForm(false);
    runCheck();
  });

  function typedLayovers() {
    return $('viaInput').value.split(',').map((text) => text.trim())
      .filter(Boolean);
  }

  function unknownPlaces() {
    return [$('fromInput').value, $('toInput').value, ...typedLayovers()]
      .filter((text) => text.trim() && !VPC.placeCode(text));
  }

  function readTrip() {
    const from = VPC.placeCode($('fromInput').value) || '';
    const to = VPC.placeCode($('toInput').value) || '';
    const typed = typedLayovers().map(VPC.placeCode).filter(Boolean);
    const matchesPage = !!detectedRoute && detectedRoute.from === from &&
      detectedRoute.to === to && detectedRoute.stops.join() === typed.join();
    // Use the page's own flights unless the boxes were edited by hand.
    const isFromPage = matchesPage && detectedRoute.slices.length > 0;
    const date = $('dateInput').value;
    const keepsDates = isFromPage && date === dateOf(detectedRoute.slices[0]);
    const slices = isFromPage
      ? detectedRoute.slices.map((slice) => slice.map((leg) =>
        keepsDates ? leg : { from: leg.from, to: leg.to }))
      : [VPCItinerary.legsFromCodes([from, ...typed, to])];
    return {
      from, to, via: typed.join(', '), date, slices,
      incomplete: matchesPage && detectedRoute.incomplete,
      needsFlight: matchesPage && !isFromPage
    };
  }

  // Countries without an airport have codes like "@MC".
  function codeLabel(code) { return code.replace('@', ''); }

  function renderEnds(trip) {
    const cityOf = (code) => (VPC.airportInfo(code) || { city: '' }).city;
    $('routeBtn').hidden = !trip.from || !trip.to;
    $('fromCode').textContent = codeLabel(trip.from);
    $('toCode').textContent = codeLabel(trip.to);
    $('fromCity').textContent = cityOf(trip.from);
    $('toCity').textContent = cityOf(trip.to);
    if ($('routeBtn').hidden) openForm(true);
  }

  async function runCheck() {
    const trip = readTrip();
    const traveler = activeTraveler();
    renderEnds(trip);
    renderWho(traveler);
    const isReady = VPCTravelers.isReady(traveler);
    $('needTraveler').hidden = isReady;
    $('result').hidden = !isReady || $('routeBtn').hidden;
    if ($('result').hidden) return;
    currentTrip = trip;
    const { demoOverrides = {} } = await store.get('demoOverrides');
    renderResult(trip, VPCAdvice.advise(traveler, trip, demoOverrides));
    renderCompare(trip, demoOverrides);
  }

  function renderWho(traveler) {
    $('travelerName').textContent = traveler
      ? traveler.name || 'Unnamed' : 'Add';
    $('travelerInitial').textContent = traveler
      ? initialOf(traveler.name) : '+';
  }

  // How far to trust a source, so weak ones never look like checked ones.
  function trustText(basis) {
    return {
      written: 'prototype rule, not checked',
      dataset: `third-party, ${self.VPC_VISA_UPDATED}`,
      official: `official, read ${VPCTransit.READ_ON}`,
      summary: 'from a search summary',
      lookup: 'look up your passport there'
    }[basis];
  }

  // "Source: <bold name>, how far to trust it"
  function sourceLine(stop) {
    if (!stop.basis || stop.basis === 'profile') return null;
    const line = element('p', 'source', 'Source: ');
    const link = stop.basis === 'dataset' ? PASSPORT_INDEX : stop.source;
    line.append(link ? linkTo(link) : element('b', '', 'This prototype'),
      `, ${trustText(stop.basis)}`);
    return line;
  }

  function linkTo({ url, label }) {
    const link = element('a', '', label);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener';
    return link;
  }

  function linksOf(stop) {
    const isShown = (link) => stop.basis === 'dataset'
      ? link.url === PASSPORT_INDEX.url
      : !!stop.source && link.url === stop.source.url;
    return (stop.steps || []).filter((link) => !isShown(link)).map(linkTo);
  }

  function placeLine(stop) {
    const line = element('div', 'place', '');
    const place = VPC.airportInfo(stop.code);
    line.append(element('b', '', codeLabel(stop.code)),
      place ? ` ${place.city}` : '');
    if (stop.role === 'Layover') line.append(', layover');
    return line;
  }

  function station(stop) {
    const item = element('li', `station ${stop.tone}`, '');
    item.append(element('span', 'mark', MARKS[stop.tone]));
    if (stop.role === 'Start') {
      item.append(placeLine(stop));
      return item;
    }
    const box = element('details', '', '');
    const summary = element('summary', '', '');
    summary.append(placeLine(stop), element('div', 'answer', stop.short));
    // Stops on the checklist already show their reason there.
    if (stop.reason && !onChecklist(stop)) {
      summary.append(element('div', 'reason', stop.reason));
    }
    const more = element('div', 'more', '');
    if (stop.changeNote) more.append(element('p', 'change', stop.changeNote));
    more.append(element('p', '', stop.detail), ...linksOf(stop));
    if (stop.isUnsure) {
      more.append(element('p', '',
        'Other visas can sometimes help. Ask the official source.'));
    }
    const source = sourceLine(stop);
    if (source) more.append(source);
    box.append(summary, more);
    item.append(box);
    return item;
  }

  function directionBlock(direction, index, count) {
    const block = element('section', 'direction', '');
    if (count > 1) {
      block.append(element('h2', '', index === 0 ? 'Going' : 'Coming back'));
    }
    const line = element('ul', '', '');
    line.append(...[direction.from, ...direction.stops].map(station));
    block.append(line);
    return block;
  }

  function checklistItem(trip, item) {
    const key = [state.activeId, trip.from, trip.to, item.todo].join('|');
    const row = element('li', '', '');
    const label = element('label', '', '');
    const box = element('input', '', '');
    box.type = 'checkbox';
    box.checked = !!done[key];
    box.addEventListener('change', () => {
      if (box.checked) done[key] = true;
      else delete done[key];
      store.set({ done });
    });
    const text = element('span', '', '');
    text.append(element('b', '', item.todo));
    if (item.codes.length > 0) text.append(` ${item.codes.map(codeLabel).join(', ')}`);
    label.append(box, text);
    row.append(label);
    if (item.reason) row.append(element('p', 'reason', item.reason));
    const source = item.stop && sourceLine(item.stop);
    if (source) row.append(source);
    return row;
  }

  function renderChecklists(trip, items) {
    const lists = [
      ['danger', 'caution', 'to sort out'], ['warn', 'checks', 'to check']
    ];
    for (const [tone, id, words] of lists) {
      const matching = items.filter((item) => item.tone === tone);
      $(id).hidden = matching.length === 0;
      $(`${id}Title`).textContent = `${matching.length} ${words}`;
      $(`${id}List`).replaceChildren(
        ...matching.map((item) => checklistItem(trip, item)));
    }
  }

  function onChecklist(stop) {
    return stop.tone === 'danger' || stop.tone === 'warn';
  }

  function renderResult(trip, checked) {
    const { tone, text } = VPCAdvice.verdict(checked);
    $('verdict').hidden = checked.items.length > 0;
    $('verdict').textContent = text;
    $('verdict').className = `${tone}-text`;
    renderChecklists(trip, checked.items);
    const { directions } = checked;
    $('directions').replaceChildren(...directions.map((direction, index) =>
      directionBlock(direction, index, directions.length)));
    $('pickFlight').hidden = !trip.needsFlight;
    $('missing').hidden = !trip.incomplete;
    $('saveTripBtn').textContent = 'Save trip';
  }

  // The same trip for everyone else, to compare document combinations.
  function renderCompare(trip, overrides) {
    const others = state.travelers.filter((traveler) =>
      traveler.id !== state.activeId && VPCTravelers.isReady(traveler));
    $('compare').hidden = others.length === 0;
    $('compareList').replaceChildren(...others.map((traveler) => {
      const { tone, text } =
        VPCAdvice.verdict(VPCAdvice.advise(traveler, trip, overrides));
      const row = element('button', '', traveler.name || 'Unnamed');
      row.append(element('b', `${tone}-text`, text));
      row.addEventListener('click', () => {
        state.activeId = traveler.id;
        travelersView.render();
        saveTravelers();
      });
      return row;
    }));
  }

  $('saveTripBtn').addEventListener('click', async () => {
    const { savedTrips = [], demoOverrides = {} } =
      await store.get(['savedTrips', 'demoOverrides']);
    const traveler = activeTraveler();
    const isSame = (trip) => trip.profile.id === traveler.id &&
      JSON.stringify(trip.slices) === JSON.stringify(currentTrip.slices);
    $('saveTripBtn').textContent = 'Saved';
    if (savedTrips.some(isSame)) return;
    const checked = VPCAdvice.advise(traveler, currentTrip, demoOverrides);
    savedTrips.push({
      ...currentTrip, id: Date.now().toString(36),
      profile: JSON.parse(JSON.stringify(traveler)),
      ...answerOf(checked), lastChecked: Date.now(), change: null
    });
    await store.set({ savedTrips });
  });

  // ---------- saved trips ----------
  function answerOf(checked) {
    return {
      snapshot: VPCTransit.snapshotOf(checked),
      verdict: VPCAdvice.verdict(checked)
    };
  }

  function smallButton(label, onClick) {
    const node = element('button', 'link', label);
    node.addEventListener('click', onClick);
    return node;
  }

  async function changeSaved(edit) {
    const { savedTrips = [], demoOverrides = {} } =
      await store.get(['savedTrips', 'demoOverrides']);
    await store.set({ savedTrips: edit(savedTrips, demoOverrides) });
  }

  function accept(trip, overrides) {
    const checked = VPCAdvice.advise(trip.profile, trip, overrides);
    return { ...trip, ...answerOf(checked), change: null };
  }

  function openSaved(trip) {
    const slices = trip.slices || [];
    const stops = slices.length > 0 ? connectionCodes(slices[0]) : [];
    useRoute({
      from: trip.from, to: trip.to, stops, slices,
      incomplete: !!trip.incomplete
    }, trip.date);
    showView('trip');
  }

  function savedRow(trip) {
    const row = element('li', '', '');
    const open = element('button', 'trip-open', '');
    const path = [trip.from, trip.via, trip.to].filter(Boolean)
      .map(codeLabel).join(', ');
    const label = element('span', '', path);
    if (trip.profile.name) label.append(` for ${trip.profile.name}`);
    // Trips saved by older versions have no verdict.
    const { tone, text } = trip.verdict ||
      { tone: trip.tone, text: trip.snapshot.headline };
    open.append(label, element('b', `${tone}-text`, text));
    open.addEventListener('click', () => openSaved(trip));
    const remove = element('button', 'remove', '×');
    remove.setAttribute('aria-label', `Delete trip ${path}`);
    remove.addEventListener('click', () => changeSaved((trips) =>
      trips.filter((other) => other.id !== trip.id)));
    row.append(open, remove);
    if (trip.change) {
      const note = element('div', 'change', `${trip.change.note} `);
      note.append(smallButton('Mark reviewed', () => changeSaved(
        (trips, overrides) => trips.map((other) =>
          other.id === trip.id ? accept(other, overrides) : other))));
      row.append(note);
    }
    return row;
  }

  async function renderSaved() {
    const { savedTrips = [] } = await store.get('savedTrips');
    const changed = savedTrips.filter((trip) => trip.change).length;
    $('savedBadge').hidden = changed === 0;
    $('savedBadge').textContent = changed;
    $('noTrips').hidden = savedTrips.length > 0;
    $('tripList').replaceChildren(...savedTrips.map(savedRow));
  }

  const recheck = () => chrome.runtime.sendMessage({ type: 'recheck' });
  $('recheckBtn').addEventListener('click', recheck);

  // ---------- demo tools ----------
  $('simulateBtn').addEventListener('click', async () => {
    const { savedTrips = [], demoOverrides = {} } =
      await store.get(['savedTrips', 'demoOverrides']);
    if (savedTrips.length === 0) { alert('Save a trip first.'); return; }
    const versions = { ...demoOverrides.versions };
    const notes = { ...demoOverrides.notes };
    for (const trip of savedTrips) {
      const place = VPC.airportInfo(trip.to);
      if (!place) continue;
      const rule = VPC.DESTINATIONS[place.country];
      versions[place.country] =
        (versions[place.country] || (rule ? rule.version : 1)) + 1;
      notes[place.country] =
        `Demo: ${VPC.countryName(place.country)} updated its entry page.`;
    }
    await store.set({ demoOverrides: { versions, notes } });
    await recheck();
    runCheck();
  });
  $('resetDemoBtn').addEventListener('click', async () => {
    await store.remove('demoOverrides');
    await changeSaved((trips) => trips.map((trip) => accept(trip, {})));
    runCheck();
  });
  $('openDemo').addEventListener('click',
    () => chrome.tabs.create({ url: DEMO_URL }));

  // ---------- stored data ----------
  async function saveTravelers() {
    await store.set({ travelers: state.travelers, activeId: state.activeId });
    runCheck();
  }

  async function loadTravelers() {
    const saved =
      await store.get(['travelers', 'activeId', 'profile', 'done']);
    done = saved.done || {};
    if (saved.travelers) {
      state.travelers = saved.travelers;
      state.activeId = saved.activeId;
    } else if (saved.profile) {
      state.travelers = [VPCTravelers.fromOldProfile(saved.profile)];
      state.activeId = state.travelers[0].id;
    }
  }

  $('deleteAllBtn').addEventListener('click', async () => {
    if (!confirm('Delete every traveler and saved trip?')) return;
    await store.clear();
    state.travelers.length = 0;
    done = {};
    state.activeId = null;
    travelersView.render();
    runCheck();
    renderSaved();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.savedTrips) renderSaved();
  });

  function fillStaticText() {
    for (const [code, [city]] of Object.entries(VPC.AIRPORTS)) {
      const option = element('option', '', city);
      option.value = code;
      $('airportList').append(option);
    }
    $('entrySource').textContent = 'Passport Index, a third-party dataset ' +
      `from ${self.VPC_VISA_UPDATED}. Japan and places it leaves out use ` +
      'other sources, named in each answer. Exceptions for Canada and ' +
      'Mexico are not checked.';
    $('layoverSource').textContent = 'mostly official U.S., Canada, UK and ' +
      `EU pages, read ${VPCTransit.READ_ON}. Each answer names its source.`;
  }

  let travelersView = null;
  (async function start() {
    fillStaticText();
    await loadTravelers();
    travelersView = self.VPCPanelTravelers.mount(state, saveTravelers);
    await renderSiteAccess();
    renderSaved();
    runCheck();
    detectFromActiveTab();
  })();
})();
