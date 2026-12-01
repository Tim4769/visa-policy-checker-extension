/*
 * Visa Policy Checker: personal reasons and the checklist (after transit.js).
 * Nothing here is scripted per person. Each document is tried against the
 * rules (alone, missing, or added) to learn whether it changes an answer.
 */
(function (root) {
  'use strict';

  const VPC = root.VPC;
  const VPCTransit = root.VPCTransit;
  const VPCTravelers = root.VPCTravelers;

  // Higher is worse. A document helps when it lowers this.
  const RANK = { ok: 0, info: 1, muted: 2, warn: 2, danger: 3 };
  const SURE_RANK = 1;
  const MAX_SUGGESTIONS = 3;
  const MAX_IDLE = 2;
  const ENTRY_VISA = new Set(['visa_required', 'evisa_required',
    'visa_on_arrival']);
  const COMMON_VISAS = ['US', 'CA', 'GB', 'SCHENGEN', 'JP', 'AU', 'NZ'];
  const COMMON_RESIDENCE = [
    ['permanent', 'US'], ['permanent', 'CA'], ['residence', 'SCHENGEN'],
    ['residence', 'JP']
  ];

  function stopsOf(checked) {
    return checked.directions.flatMap((direction) => direction.stops);
  }

  function withArticle(noun) {
    return `${/^[AEIO]/.test(noun) ? 'an' : 'a'} ${noun}`;
  }

  function joinWith(word, names) {
    if (names.length <= 1) return names.join('');
    const last = names[names.length - 1];
    return `${names.slice(0, -1).join(', ')} ${word} ${last}`;
  }

  function namesOf(documents) {
    return [...new Set(documents.map(VPCTravelers.documentLabel))];
  }

  function yours(word, documents) {
    return `Your ${joinWith(word, namesOf(documents))}`;
  }

  function passportOf(traveler) {
    const adjective = VPC.PASSPORT_ADJ[traveler.passport];
    return adjective ? `${adjective} passport`
      : `passport from ${VPC.countryName(traveler.passport)}`;
  }

  function areaOfStop(stop) {
    const place = VPC.airportInfo(stop.code);
    return place ? VPCTravelers.areaOf(place.country) : stop.code;
  }

  function candidates(stops, traveler) {
    const areas = [...new Set([...stops.map(areaOfStop), ...COMMON_VISAS])];
    const visas = areas.map((area) => VPCTravelers.newDocument('visa', area));
    const residence = COMMON_RESIDENCE.map(([kind, country]) =>
      VPCTravelers.newDocument(kind, country));
    const held = new Set(traveler.documents.filter((item) => item.isOn)
      .map(VPCTravelers.documentId));
    const home = VPCTravelers.areaOf(traveler.passport);
    return [...visas, ...residence].filter((item) =>
      !held.has(VPCTravelers.documentId(item)) && item.country !== home);
  }

  // The rank of every stop if the traveler had exactly these documents.
  function ranksWith(documents, traveler, trip, overrides) {
    const checked =
      VPCTransit.checkTrip({ ...traveler, documents }, trip, overrides);
    return stopsOf(checked).map((stop) => RANK[stop.tone]);
  }

  // Which documents matter at each stop, found by trying them.
  function findFacts(traveler, trip, overrides, stops) {
    const rank = (documents) =>
      ranksWith(documents, traveler, trip, overrides);
    const active = traveler.documents.filter((item) => item.isOn);
    const now = rank(active);
    const none = rank([]);
    const alone = active.map((item) => [item, rank([item])]);
    const unexpired = active.filter((item) => item.expires).map((item) =>
      [item, rank([...active, { ...item, expires: '' }])]);
    const added = candidates(stops, traveler).map((item) =>
      [item, rank([...active, item])]);
    return stops.map((stop, i) => {
      const helps = ([, ranks]) =>
        ranks[i] < none[i] && ranks[i] === now[i];
      const lowers = ([, ranks]) => ranks[i] < now[i];
      const canUse = ([item]) => item.kind === 'visa' ||
        VPCTravelers.areaOf(item.country) !== areaOfStop(stop);
      const first = ([item]) => item;
      const expired = unexpired.filter(lowers).map(first);
      const helpful = added.filter((entry) => lowers(entry) && canUse(entry));
      return {
        helping: alone.filter(helps).map(first), expired,
        idle: active.filter((item) => !expired.includes(item) &&
          !alone.some((entry) => entry[0] === item && helps(entry))),
        sure: helpful.filter(([, ranks]) => ranks[i] <= SURE_RANK).map(first),
        possible: helpful.filter(([, ranks]) => ranks[i] > SURE_RANK).map(first)
      };
    });
  }

  function reasonWhenFine(stop, facts, traveler) {
    if (facts.helping.length > 0) {
      return `${yours('or', facts.helping)} should cover this.`;
    }
    if (stop.why) return stop.why;
    if (stop.status === 'citizen') return 'You hold this country\'s passport.';
    if (stop.status === 'domestic') return 'You don\'t cross a border here.';
    if (stop.status === 'visa_free') {
      return `Your ${passportOf(traveler)} is enough for a short visit.`;
    }
    return '';
  }

  function suggestion(stop, facts) {
    // "Get a Japan visa" does not need "a Japan visa should work" too.
    const isNew = (item) => !ENTRY_VISA.has(stop.status) ||
      VPCTravelers.areaOf(item.country) !== areaOfStop(stop);
    const pick = (documents) =>
      namesOf(documents.filter(isNew)).slice(0, MAX_SUGGESTIONS);
    const sure = pick(facts.sure);
    const possible = pick(facts.possible);
    if (stop.status === 'resident_unlisted') {
      return `Add your ${joinWith('or', namesOf(facts.sure))} to check this.`;
    }
    if (sure.length > 0) {
      return `${sentence(sure)} should also work.`;
    }
    if (possible.length > 0) return `${sentence(possible)} might exempt you.`;
    return '';
  }

  function sentence(names) {
    const text = joinWith('or', names.map(withArticle));
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  // Why this traveler needs something, from the most useful fact known.
  function reasonForNeed(stop, facts, traveler) {
    if (facts.expired.length > 0) {
      const [item] = facts.expired;
      return `${yours('', [item])} would work, but it expires ` +
        `${VPCTravelers.dateLabel(item.expires)}.`;
    }
    if (stop.because) return stop.because;
    if (facts.idle.length === 0 || stop.tone !== 'danger') {
      return `Your ${passportOf(traveler)} needs one.`;
    }
    const names = namesOf(facts.idle).slice(0, MAX_IDLE);
    if (stop.isComplete) {
      const verb = names.length > 1 ? 'don\'t' : 'doesn\'t';
      return `Your ${joinWith('and', names)} ${verb} change this.`;
    }
    return `You have ${joinWith('and', names.map(withArticle))}, but not ` +
      `${withArticle(stop.need)}.`;
  }

  function reasonWhenNot(stop, facts, traveler) {
    if (stop.status === 'check_entry') return 'Not in this prototype yet.';
    if (facts.helping.length > 0) {
      return `${yours('or', facts.helping)} may exempt you.`;
    }
    if (stop.status === 'visa_on_arrival') {
      return `Your ${passportOf(traveler)} gets one at the airport.`;
    }
    const reason = stop.need ? reasonForNeed(stop, facts, traveler) : '';
    // An expired document that works is already the way forward.
    const next = facts.expired.length > 0 ? '' : suggestion(stop, facts);
    return [reason, next].filter(Boolean).join(' ');
  }

  function todoFor(stop) {
    const place = VPC.airportInfo(stop.code);
    const city = place ? place.city : stop.code;
    if (stop.todo) return stop.todo(city);
    if (stop.need) return `Get ${withArticle(stop.need)}`;
    return {
      no_admission: `Check whether you can enter at ${city}`,
      visa_on_arrival: `Plan for a visa on arrival in ${city}`,
      visa_free_conditional: `Confirm you are exempt in ${city}`,
      likely_free: `Confirm you can enter ${city} without a visa`,
      check_entry: `Check entry rules for ${city}`,
      resident_unlisted: 'Add your re-entry document'
    }[stop.status] || `Check the rules for ${city}`;
  }

  function checklist(stops, warnings) {
    const items = new Map();
    for (const stop of stops) {
      if (stop.tone !== 'danger' && stop.tone !== 'warn') continue;
      const todo = todoFor(stop);
      // One visa can cover several stops.
      const item = items.get(todo) ||
        { todo, tone: stop.tone, reason: stop.reason, stop, codes: [] };
      if (!item.codes.includes(stop.code)) item.codes.push(stop.code);
      items.set(todo, item);
    }
    const passport = warnings.map((warning) =>
      ({ ...warning, stop: null, codes: [] }));
    return [...passport, ...items.values()];
  }

  // The trip check plus a personal reason at every stop and the checklist.
  function advise(traveler, trip, overrides) {
    const checked = VPCTransit.checkTrip(traveler, trip, overrides);
    const stops = stopsOf(checked);
    // Trips saved by older versions have no documents to try.
    const person = { documents: [], ...traveler };
    const facts = traveler.documents
      ? findFacts(person, trip, overrides, stops) : [];
    stops.forEach((stop, i) => {
      if (!facts[i]) return;
      const isFine = RANK[stop.tone] <= SURE_RANK;
      stop.reason = isFine ? reasonWhenFine(stop, facts[i], person)
        : reasonWhenNot(stop, facts[i], person);
      stop.isUnsure = !isFine && !stop.isComplete && facts[i].idle.length > 0;
    });
    return { ...checked, items: checklist(stops, checked.warnings) };
  }

  // One line that sums up the trip.
  function verdict(advised) {
    const count = (tone) =>
      advised.items.filter((item) => item.tone === tone).length;
    const toFix = count('danger');
    const toCheck = count('warn');
    const unknown = stopsOf(advised)
      .filter((stop) => stop.tone === 'muted').length;
    if (toFix > 0 && toCheck > 0) {
      return {
        tone: 'danger', text: `${toFix} to sort out, ${toCheck} to check`
      };
    }
    if (toFix > 0) return { tone: 'danger', text: `${toFix} to sort out` };
    if (toCheck > 0) return { tone: 'warn', text: `${toCheck} to check` };
    if (unknown > 0) return { tone: 'muted', text: `${unknown} unknown` };
    return { tone: 'ok', text: 'Nothing flagged' };
  }

  root.VPCAdvice = { advise, verdict };
})(typeof self !== 'undefined' ? self : globalThis);
