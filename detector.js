/*
 * Visa Policy Checker: itinerary detector.
 * Runs inside booking pages (as a content script, after rules.js). Split in two parts:
 *   collectPageSignals(): reads the page (search boxes, URL, title, structured data, text)
 *   detectFromSignals():  pure logic that turns those signals into { from, to, method }
 * Nothing read here leaves the browser; it is only sent to the extension's own side panel.
 */
(function (root) {
  'use strict';

  // Three-letter capitals that show up on travel pages but are not airports.
  const NOT_AIRPORTS = new Set((
    'USD EUR GBP CAD JPY CNY MXN INR KRW AUD CHF HKD SGD NZD BRL USA GMT UTC EST EDT CST CDT MST MDT PST PDT ' +
    'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC MON TUE WED THU FRI SAT SUN ' +
    'THE AND FOR ONE WAY ALL AIR NEW TSA FAQ APP MAP HRS MIN MAX NON VIA BAG ADD OFF YES ANY TOP HOT NOW BUY'
  ).split(' '));

  // ---------- reading the page ----------

  function words(label) {
    return String(label || '')
      .replace(/([a-z])([A-Z])/g, '$1 $2') // camelCase -> camel Case
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter(Boolean);
  }

  // Is this search box / button about where you fly from, or to?
  function classifyLabel(label) {
    const w = new Set(words(label));
    const placeWord = w.has('airport') || w.has('city') || w.has('code') || w.has('location') || w.has('select');
    const isFrom = w.has('from') || w.has('origin') || w.has('orig') || w.has('leaving') ||
      ((w.has('departure') || w.has('depart') || w.has('dep')) && placeWord);
    const isTo = w.has('to') || w.has('destination') || w.has('dest') || w.has('going') ||
      ((w.has('arrival') || w.has('arrive') || w.has('arr')) && placeWord);
    if (isFrom && !isTo) return 'from';
    if (isTo && !isFrom) return 'to';
    return null; // neither, or ambiguous like "Swap origin and destination"
  }

  function labelTextOf(el) {
    try {
      return el.labels ? [...el.labels].map((l) => l.textContent).join(' ') : '';
    } catch (e) {
      return '';
    }
  }

  function collectPageSignals(doc, loc) {
    const fields = [];
    const els = doc.querySelectorAll('input, select, button, [role="combobox"], [aria-label]');
    for (const el of els) {
      if (fields.length >= 80) break;
      const get = (a) => (el.getAttribute && el.getAttribute(a)) || '';
      const label = [get('aria-label'), get('name'), el.id || '', get('placeholder'), get('data-testid'), labelTextOf(el)]
        .filter(Boolean).join(' | ').slice(0, 300);
      const role = classifyLabel(label);
      if (!role) continue;
      const value = typeof el.value === 'string' ? el.value : '';
      const text = el.tagName === 'BUTTON' ? (el.textContent || '').trim() : '';
      fields.push({ role, label, value: value.slice(0, 200), text: text.slice(0, 200) });
    }

    const ld = [];
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
      if (ld.length >= 5) break;
      ld.push((s.textContent || '').slice(0, 50000));
    }

    let cachedText = null;
    return {
      href: loc.href,
      title: doc.title || '',
      fields,
      ld,
      // Reading all page text is slow, so only do it if the cheaper signals found nothing.
      text() {
        if (cachedText === null) cachedText = (doc.body ? doc.body.innerText || doc.body.textContent || '' : '').slice(0, 40000);
        return cachedText;
      }
    };
  }

  // ---------- turning signals into a route ----------

  function makeHelpers(VPC) {
    const isKnown = (c) => !!VPC.airportInfo(c);
    const okCode = (c) => /^[A-Z]{3}$/.test(c) && !NOT_AIRPORTS.has(c);

    // Find an airport in a piece of text like "Pittsburgh, PA (PIT-Pittsburgh Intl.)",
    // "Where from? Pittsburgh PIT", "pit" or "Tokyo".
    function placeFromText(text, allowUnknown) {
      const t = String(text || '').trim();
      if (!t) return null;
      if (/^[A-Za-z]{3}$/.test(t)) {
        const c = t.toUpperCase();
        if (okCode(c) && (allowUnknown || isKnown(c))) return c;
      }
      const caps = [...t.matchAll(/\b([A-Z]{3})\b/g)].map((m) => m[1]).filter(okCode);
      const known = caps.find(isKnown);
      if (known) return known;
      if (allowUnknown) {
        const m = t.match(/\(([A-Z]{3})(?:[-–\s)]|$)/) || t.match(/\b([A-Z]{3})\)?\s*$/);
        if (m && okCode(m[1])) return m[1];
      }
      return VPC.codeFromCity(t);
    }

    const pair = (from, to, method) =>
      from && to && from !== to ? { from, to, method } : null;

    // For a search box: an exact known airport code anywhere in its value, label or button
    // text wins ("Where to? London LHR" -> LHR, not the city code LON); then an unknown code
    // in the value; then a city name.
    function placeFromField(f) {
      const all = `${f.value} | ${f.label} | ${f.text}`;
      const known = [...all.matchAll(/\b([A-Z]{3})\b/g)].map((m) => m[1]).find((c) => okCode(c) && isKnown(c));
      if (known) return known;
      const v = String(f.value || '').trim();
      // A bare upper-case code (hidden "AirportCode" boxes). Not lower case: that's someone
      // half-way through typing a city ("alb…").
      if (/^[A-Z]{3}$/.test(v) && okCode(v)) return v;
      const m = v.match(/\(([A-Z]{3})(?:[-–\s)]|$)/) || v.match(/\b([A-Z]{3})\)?\s*$/);
      if (m && okCode(m[1])) return m[1];
      // City picked instead of an airport: Google then labels the box just "Where from?" with
      // the value "Portland", so look the box's text up as a city name.
      // (Long labels are result descriptions like "From 1245 US dollars…", not search boxes.)
      return VPC.codeFromCity(f.value, true) || VPC.codeFromCity(f.text, true) ||
        (String(f.label).length <= 60 ? VPC.codeFromCity(f.label) : null);
    }

    return { isKnown, okCode, placeFromText, placeFromField, pair };
  }

  const FROM_KEYS = new Set(['from', 'f', 'orig', 'origin', 'origincode', 'originairport', 'originlocationcode',
    'dep', 'depart', 'departure', 'departureairport', 'departurecity', 'fromairport', 'flyfrom', 'source', 'org']);
  const TO_KEYS = new Set(['to', 't', 'dest', 'destination', 'destinationcode', 'destinationairport',
    'destinationlocationcode', 'arr', 'arrive', 'arrival', 'arrivalairport', 'arrivalcity', 'toairport', 'flyto']);
  const normKey = (k) => String(k).toLowerCase().replace(/[^a-z]/g, '');

  function fromSiteUrl(href, h) {
    let u;
    try { u = new URL(href); } catch (e) { return null; }
    const host = u.hostname;
    const path = u.pathname;
    let m;
    if (/(^|\.)kayak\.|(^|\.)momondo\./.test(host) && (m = path.match(/\/flights\/([A-Za-z]{3})[^-/]*-([A-Za-z]{3})/))) {
      return h.pair(m[1].toUpperCase(), m[2].toUpperCase(), 'the search link');
    }
    if (/(^|\.)skyscanner\./.test(host) && (m = path.match(/\/transport\/flights\/([a-z]{3})[a-z]?\/([a-z]{3})[a-z]?\//i))) {
      return h.pair(m[1].toUpperCase(), m[2].toUpperCase(), 'the search link');
    }
    if (/(^|\.)(expedia|orbitz|travelocity)\./.test(host)) {
      const leg = u.searchParams.get('leg1') || '';
      const codes = [...leg.matchAll(/\(([A-Z]{3})[-)]/g)].map((x) => x[1]);
      if (codes.length >= 2) return h.pair(codes[0], codes[1], 'the search link');
    }
    return null;
  }

  // Generic: ?from=PIT&to=HND, ?f=PIT&t=HND (United), slices=[{"orig":"PIT","dest":"HND"}] (American), ...
  function fromGenericUrl(href, h) {
    let u;
    try { u = new URL(href); } catch (e) { return null; }
    let from = null;
    let to = null;
    for (const [k, v] of u.searchParams) {
      const key = normKey(k);
      if (!from && FROM_KEYS.has(key)) from = h.placeFromText(v, true);
      else if (!to && TO_KEYS.has(key)) to = h.placeFromText(v, true);
    }
    if (from && to) return h.pair(from, to, 'the search link');

    let decoded = href;
    try { decoded = decodeURIComponent(href); } catch (e) { /* keep raw */ }
    from = null; to = null;
    for (const m of decoded.matchAll(/["']?([A-Za-z_]+)["']?\s*[:=]\s*["']?([A-Z]{3})(?![A-Za-z])/g)) {
      const key = normKey(m[1]);
      if (!h.okCode(m[2])) continue;
      if (!from && FROM_KEYS.has(key)) from = m[2];
      else if (!to && TO_KEYS.has(key)) to = m[2];
    }
    return from && to ? h.pair(from, to, 'the search link') : null;
  }

  function fromFields(fields, h) {
    let from = null;
    let to = null;
    for (const f of fields) {
      if ((f.role === 'from' && from) || (f.role === 'to' && to)) continue;
      const place = h.placeFromField(f);
      if (!place) continue;
      if (f.role === 'from') from = place; else to = place;
      if (from && to) break;
    }
    return h.pair(from, to, 'the search boxes');
  }

  // schema.org FlightReservation / Flight (common on airline confirmation pages).
  function fromStructuredData(ld, h) {
    for (const raw of ld) {
      let data;
      try { data = JSON.parse(raw); } catch (e) { continue; }
      const stack = [data];
      let guard = 0;
      while (stack.length && guard++ < 2000) {
        const o = stack.pop();
        if (!o || typeof o !== 'object') continue;
        const dep = o.departureAirport && (o.departureAirport.iataCode || o.departureAirport);
        const arr = o.arrivalAirport && (o.arrivalAirport.iataCode || o.arrivalAirport);
        if (typeof dep === 'string' && typeof arr === 'string') {
          const p = h.pair(dep.toUpperCase(), arr.toUpperCase(), 'the booking details');
          if (p) return p;
        }
        for (const v of Object.values(o)) if (v && typeof v === 'object') stack.push(v);
      }
    }
    return null;
  }

  // "Pittsburgh to Tokyo | Google Flights", "PIT to HND, 12/20", "Cheap flights from Pittsburgh to Tokyo"
  function fromTitle(title, h) {
    const m = String(title || '').match(/^(.*?)\s+to\s+(.*)$/i);
    if (!m) return null;
    const left = m[1].replace(/^.*\bfrom\s+/i, '');
    return h.pair(h.placeFromText(left, false), h.placeFromText(m[2], false), 'the page title');
  }

  // Flight codes in the page text. Two shapes:
  //   "PIT → HND", "AUS–ABQ", "PIT to HND"               (known airports only)
  //   result rows: "5:00 AM\nPDX\n12:31 PM\nABQ"          (Google Flights' list; a strong shape)
  // Counts every match and returns the most common route, so one stray ad doesn't win.
  const TIME = String.raw`\d{1,2}:\d{2}(?:\s?[AaPp]\.?[Mm]\.?)?(?:\s?\+\d)?`;
  const ROW_RE = new RegExp(String.raw`(?:^|\n)\s*${TIME}\s*\n\s*([A-Z]{3})\s*\n\s*${TIME}\s*\n\s*([A-Z]{3})\s*(?=\n|$)`, 'g');
  const PAIR_RE = /\b([A-Z]{3})\s*(?:→|–|—|-|to)\s*([A-Z]{3})\b/g;

  function fromText(text, h) {
    const t = String(text || '');
    const counts = new Map();
    const add = (a, b) => {
      if (a === b || !h.okCode(a) || !h.okCode(b)) return;
      counts.set(`${a}-${b}`, (counts.get(`${a}-${b}`) || 0) + 1);
    };
    for (const m of t.matchAll(ROW_RE)) add(m[1], m[2]);
    for (const m of t.matchAll(PAIR_RE)) if (h.isKnown(m[1]) && h.isKnown(m[2])) add(m[1], m[2]);
    let best = null;
    for (const [key, n] of counts) if (!best || n > best[1]) best = [key, n];
    if (!best) return null;
    const [from, to] = best[0].split('-');
    return h.pair(from, to, 'the flight results');
  }

  function searchedRoute(sig, VPC) {
    const h = makeHelpers(VPC);
    const text = () => (typeof sig.text === 'function' ? sig.text() : sig.text || '');
    return fromSiteUrl(sig.href, h) ||
      fromFields(sig.fields || [], h) ||
      fromGenericUrl(sig.href, h) ||
      fromStructuredData(sig.ld || [], h) ||
      fromTitle(sig.title, h) ||
      fromText(text(), h) ||
      null;
  }

  // Adds the chosen flights (from the link or a clicked result) to the route.
  function detectFromSignals(sig, VPC, clicked) {
    const I = root.VPCItinerary;
    const linkSlices = I.slicesFromLink(sig.href);
    let route = searchedRoute(sig, VPC);
    if (linkSlices.length > 0) {
      const [outbound] = linkSlices;
      route = {
        from: I.firstAirport(outbound), to: I.lastAirport(outbound),
        method: 'the selected flight'
      };
    }
    if (!route) return null;
    const countryOf = (code) => (VPC.airportInfo(code) || {}).country;
    const chosen = I.combine(linkSlices, clicked, route, countryOf);
    if (chosen.slices.length > 0 && linkSlices.length === 0) {
      route = {
        from: I.firstAirport(chosen.slices[0]),
        to: I.lastAirport(chosen.slices[0]), method: 'the flight you clicked'
      };
    }
    return { ...route, slices: chosen.slices, incomplete: chosen.incomplete };
  }

  function isAirportCode(code, VPC) {
    return !NOT_AIRPORTS.has(code) && !!VPC.airportInfo(code);
  }

  root.VPCDetect = { searchedRoute, isAirportCode, collectPageSignals, detectFromSignals, classifyLabel };
})(typeof self !== 'undefined' ? self : globalThis);
