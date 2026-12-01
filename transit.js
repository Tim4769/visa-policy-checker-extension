/*
 * Visa Policy Checker: checks every stop of an itinerary (runs after travelers.js).
 * Transit rules for the U.S., Canada, the UK and the Schengen Area come from
 * the official pages in SOURCES, read on READ_ON. The ESTA rule and the EU
 * visa exemptions come from search summaries of official guidance instead.
 * Other countries have no transit rule here, so the traveler must check.
 */
(function (root) {
  'use strict';

  const VPC = root.VPC;
  const READ_ON = '30 November 2026';
  const SOURCES = {
    US: {
      label: 'U.S. transit visa information',
      url: 'https://common.usembassy.gov/en/c1-visa/'
    },
    CA: {
      label: 'Government of Canada: Transit through Canada',
      url: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/transit.html'
    },
    ESTA: {
      label: 'Official ESTA website',
      url: 'https://esta.cbp.dhs.gov/'
    },
    GB: {
      label: 'UK Passenger Transit Visa Order 2014',
      url: 'https://www.legislation.gov.uk/uksi/2014/2702'
    },
    SCHENGEN: {
      label: 'EU Visa Code, Annex IV (text of 11 June 2024)',
      url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A02009R0810-20240611'
    }
  };

  const codes = (text) => new Set(text.split(' '));
  // UK Order, Schedule 1: nationals who need a visa even to stay airside.
  const UK_AIRSIDE_LIST = codes('AF AL DZ AO BD BY BW MM BI CM CO CG CD DM ' +
    'EG SV ER ET MK GM GE GH GN GW HN IN IR IQ CI JM JO KE XK LB LS LR LY MW MD ' +
    'MN NA NR NP NI NG PK PS CN RU RW SN RS SL SO ZA SS LK LC SD SZ SY TZ TL ' +
    'TT TR UG VU VN YE ZW');
  // EU Visa Code, Annex IV.
  const SCHENGEN_AIRSIDE_LIST =
    codes('AF BD CD ER ET GH IR IQ NG PK SO LK');
  // Canada: passports that may transit without a visa on some conditions.
  const CANADA_CONDITIONAL = codes('CN ID PH TH TW');

  const UK_EXEMPTING = ['US', 'US_PR', 'CA', 'CA_PR', 'AU', 'AU_PR', 'NZ',
    'NZ_PR', 'SCHENGEN_RES', 'SCHENGEN_PR'];
  const SCHENGEN_EXEMPTING = ['US', 'US_PR', 'CA', 'CA_PR', 'JP', 'JP_RES',
    'JP_PR'];

  const NO_VISA_STATUSES = new Set(['visa_free', 'citizen']);
  const PROFILE_STATUSES = new Set(['citizen', 'resident',
    'resident_unlisted', 'has_visa']);

  // Places with no passport check between them count as one zone.
  function zoneOf(country) {
    return VPC.SCHENGEN.has(country) ? 'SCHENGEN'
      : root.VPCTerritories.borderArea(country);
  }

  function zoneName(country) {
    return zoneOf(country) === 'SCHENGEN' ? 'the Schengen Area'
      : VPC.countryName(country);
  }

  function holdsAny(profile, ids) {
    return ids.some((id) => profile.heldVisas.includes(id));
  }

  // extra may hold: need (the document to get), todo (a checklist line for
  // a city), why (the reason when nothing is needed) and isComplete (the rule
  // lists every exempting document).
  function answer(tone, headline, detail, sourceKey, extra) {
    return {
      tone, headline, short: headline, detail, ...extra,
      basis: sourceKey ? 'official' : null,
      source: sourceKey ? SOURCES[sourceKey] : null
    };
  }

  function summarized(tone, headline, detail, sourceKey, extra) {
    const result = answer(tone, headline, detail, sourceKey, extra);
    return { ...result, basis: 'summary' };
  }

  function fromEntry(entry, note) {
    return {
      tone: entry.tone, headline: entry.headline, short: entry.short,
      detail: `${note} ${entry.detail}`.trim(),
      basis: entry.basis, source: entry.source, status: entry.status,
      need: entry.need, steps: entry.steps, because: entry.because
    };
  }

  const confirmExempt = { todo: (city) => `Confirm you are exempt in ${city}` };
  const checkLayover = { todo: (city) => `Check layover rules in ${city}` };

  function usTransit(entry) {
    if (NO_VISA_STATUSES.has(entry.status)) {
      return fromEntry(entry, 'You pass U.S. immigration even to connect.');
    }
    if (entry.status === 'eta_required') {
      return summarized('danger', 'ESTA needed to connect',
        'The U.S. requires an ESTA or a visa even if you only change planes.',
        'ESTA', { need: 'U.S. ESTA' });
    }
    return answer('danger', 'Visa needed to connect',
      'A layover in the U.S. needs a C-1 transit visa. If you hold another ' +
      'kind of U.S. visa, check whether it covers this trip.', 'US',
      { need: 'U.S. transit visa' });
  }

  function canadaTransit(profile, entry) {
    if (entry.status === 'visa_free_conditional') {
      return answer('ok', 'No visa needed to connect',
        'U.S. permanent residents can connect without a visa or eTA. Carry ' +
        'your passport and valid green card.', 'CA');
    }
    if (entry.status === 'eta_required') {
      return answer('danger', 'eTA needed to connect',
        'You need an eTA to connect through Canada by air.', 'CA',
        { need: 'Canada eTA' });
    }
    if (entry.status === 'visa_free') return fromEntry(entry, '');
    if (CANADA_CONDITIONAL.has(profile.passport)) {
      return answer('warn', 'May need a transit visa',
        'Your passport may allow transit without a visa if you meet ' +
        'Canada\'s conditions. Otherwise you need a transit visa.', 'CA',
        { todo: () => 'Check if you need a Canada transit visa' });
    }
    return answer('danger', 'Transit visa needed',
      'You need a transit visa to connect between international flights, ' +
      'unless you hold a visitor visa or qualify for an eTA.', 'CA',
      { need: 'Canada transit visa' });
  }

  function ukTransit(profile) {
    if (!UK_AIRSIDE_LIST.has(profile.passport)) {
      return answer('ok', 'No visa needed airside',
        'This applies only if you stay airside. If you must pass UK border ' +
        'control, for example to collect and re-check bags, check what you ' +
        'need to enter.', 'GB', { why: 'No visa needed if you stay airside.' });
    }
    if (holdsAny(profile, UK_EXEMPTING)) {
      return answer('warn', 'Likely exempt, confirm',
        'A visa or permanent residence you hold exempts you if you stay ' +
        'airside. Electronic-only documents may not count.', 'GB',
        confirmExempt);
    }
    return answer('danger', 'Transit visa needed',
      'Your nationality needs a Direct Airside Transit visa to change planes ' +
      'in the UK, even without passing border control.', 'GB',
      { need: 'UK transit visa', isComplete: true });
  }

  function schengenTransit(profile, entry, country) {
    const place = VPC.countryName(country);
    if (NO_VISA_STATUSES.has(entry.status)) {
      return fromEntry(entry, 'You could also enter during the layover.');
    }
    if (!SCHENGEN_AIRSIDE_LIST.has(profile.passport)) {
      return summarized('warn', 'Check the transit rules',
        'You are not on the EU-wide list of nationalities needing an airport ' +
        `transit visa, but ${place} can add its own. Staying airside is ` +
        'assumed.', 'SCHENGEN', checkLayover);
    }
    if (holdsAny(profile, SCHENGEN_EXEMPTING)) {
      return summarized('warn',
        'Likely exempt, confirm',
        'Your nationality is on the EU list, but a visa or residence you ' +
        'hold from the U.S., Canada or Japan exempts you airside.',
        'SCHENGEN', confirmExempt);
    }
    return answer('danger', 'Transit visa needed',
      'Your nationality needs an airport transit visa to change planes, even ' +
      'if you stay airside.', 'SCHENGEN',
      { need: 'Schengen airport transit visa' });
  }

  const DUTCH_LIMITS = {
    AW: 'between 7:00 and 23:00, without leaving the transit zone',
    SX: 'on the same calendar day', BQ: 'within 48 hours',
    CW: 'within 48 hours'
  };

  function dutchTransit(profile, country) {
    const source = root.VPCTerritories.CARIBBEAN;
    if (country === 'CW' && profile.passport === 'HT') {
      return {
        ...answer('danger', 'Transit visa needed',
          'Haitian nationals need a visa to change planes here.', null,
          { need: 'Curaçao transit visa' }), basis: 'official', source
      };
    }
    return {
      ...answer('ok', 'No visa needed to connect',
        `You need an onward ticket and must connect ${DUTCH_LIMITS[country]}.`,
        null, { why: `Connect ${DUTCH_LIMITS[country]}.` }),
      basis: 'official', source
    };
  }

  // No transit rule for this country, so say what entering would take. That
  // matters if the traveler has to leave the transit area.
  const IF_LEAVING = {
    visa_on_arrival: ['info', 'Visa on arrival if you leave the airport'],
    eta_required: ['warn', 'Authorization needed to leave the airport'],
    evisa_required: ['warn', 'E-visa needed to leave the airport'],
    visa_required: ['warn', 'Visa needed to leave the airport'],
    no_admission: ['warn', 'You may not be able to leave the airport'],
    visa_free_conditional: ['warn', 'You may need a visa to leave the airport'],
    likely_free: ['info', 'Likely no visa to leave the airport']
  };

  function otherTransit(entry) {
    if (NO_VISA_STATUSES.has(entry.status)) {
      return fromEntry(entry, 'You could also enter during the layover.');
    }
    const note = 'There is no layover rule here yet, so ask your airline ' +
      'whether you can stay airside.';
    const [tone, short] = IF_LEAVING[entry.status] ||
      ['warn', 'Check the layover rules'];
    const isOnArrival = entry.status === 'visa_on_arrival';
    return {
      ...fromEntry(entry, note), ...checkLayover, tone, short,
      headline: short, need: undefined, status: undefined,
      because: undefined,
      why: isOnArrival ? 'You can get a visa there if you leave.' : undefined
    };
  }

  function airsideAnswer(profile, entry, country) {
    if (PROFILE_STATUSES.has(entry.status)) return fromEntry(entry, '');
    const area = root.VPCTerritories.entryCountry(country);
    if (area === 'US') return usTransit(entry);
    if (area === 'CA') return canadaTransit(profile, entry);
    if (area === 'GB') return ukTransit(profile);
    if (root.VPCTerritories.DUTCH.has(country)) {
      return dutchTransit(profile, country);
    }
    if (zoneOf(country) === 'SCHENGEN') {
      return schengenTransit(profile, entry, country);
    }
    return otherTransit(entry);
  }

  // Why this connection means entering the country, or null if it does not.
  function entryReason(stop, zones) {
    const { arriving, leaving, previousZone, nextZone } = stop;
    if (arriving !== leaving) {
      return `You land at ${arriving} but leave from ${leaving}, so you must ` +
        'enter to change airports.';
    }
    if (previousZone === zones.here || nextZone === zones.here) {
      return `You also take a flight inside ${zones.name}, so you must enter ` +
        'and pass immigration.';
    }
    return null;
  }

  function checkConnection(profile, slice, index) {
    const arriving = slice[index].to;
    const leaving = slice[index + 1].from;
    const zoneAt = (code) => zoneOf((VPC.airportInfo(code) || {}).country);
    const place = VPC.airportInfo(arriving);
    if (!place) {
      return answer('muted', 'Unknown airport',
        'Check the transit rules for this stop yourself.', null);
    }
    const here = zoneOf(place.country);
    const zones = { here, name: zoneName(place.country) };
    const before = slice.slice(0, index + 1).map((leg) => zoneAt(leg.from));
    const after = slice.slice(index + 1).map((leg) => zoneAt(leg.to));
    const isDomesticSoFar = before.every((zone) => zone === here);
    if (isDomesticSoFar) {
      return answer('ok', 'No border check',
        'You have not crossed a border yet, so there is no visa check here.',
        null, { why: 'You don\'t cross a border here.' });
    }
    const trip = { from: slice[index].from, to: arriving };
    const entry = VPC.evaluateTrip(profile, trip, {});
    if (after.every((zone) => zone === here)) {
      return fromEntry(entry,
        `You enter ${zones.name} at this airport, on the way to your ` +
        'destination.');
    }
    const reason = entryReason({
      arriving, leaving, previousZone: before[index], nextZone: after[0]
    }, zones);
    if (reason) return fromEntry(entry, reason);
    return airsideAnswer(profile, entry, place.country);
  }

  function describeStop(code, role, result) {
    const place = VPC.airportInfo(code);
    const label = place ? `${place.city} (${code})` : code;
    return { ...result, code, role, label };
  }

  function dateOf(slice) { return slice[slice.length - 1].date; }

  function checkSlice(traveler, trip, slice, main) {
    const profile = root.VPCTravelers.on(traveler, dateOf(slice) || trip.date);
    const connections = slice.slice(0, -1).map((leg, index) =>
      describeStop(leg.to, 'Layover', checkConnection(profile, slice, index)));
    const ends = { from: slice[0].from, to: slice[slice.length - 1].to };
    // The first direction ends at the trip's main answer.
    const arrival = main || fromEntry(VPC.evaluateTrip(profile, ends, {}), '');
    return {
      from: describeStop(ends.from, 'Start', { tone: 'start' }),
      stops: [...connections, describeStop(ends.to, 'Arrival', arrival)]
    };
  }

  // Everything about a trip: the main answer, every stop in both directions,
  // and any document that expires too soon.
  function checkTrip(traveler, trip, overrides) {
    const slices = trip.slices || [[{ from: trip.from, to: trip.to }]];
    const date = dateOf(slices[0]) || trip.date;
    const main = VPC.evaluateTrip(root.VPCTravelers.on(traveler, date), trip,
      overrides || {});
    const directions = slices.map((slice, index) =>
      checkSlice(traveler, trip, slice, index === 0 ? main : null));
    const lastDate = dateOf(slices[slices.length - 1]) || trip.date;
    const warnings = root.VPCTravelers.warnings(traveler, lastDate);
    return { main, directions, warnings };
  }

  // Changes when any stop after the main answer changes, for trip alerts.
  function fingerprint(checked) {
    const [outbound, ...others] = checked.directions;
    return [...outbound.stops.slice(0, -1),
      ...others.flatMap((direction) => direction.stops)]
      .map((stop) => `${stop.code}:${stop.headline}`).join('|');
  }

  function snapshotOf(checked) {
    return {
      ...VPC.snapshotOf(checked.main), stopAnswers: fingerprint(checked)
    };
  }

  function hasChanged(checked, snapshot) {
    const now = snapshotOf(checked);
    return now.status !== snapshot.status || now.version !== snapshot.version ||
      (snapshot.stopAnswers !== undefined &&
        now.stopAnswers !== snapshot.stopAnswers);
  }

  root.VPCTransit = { READ_ON, checkTrip, snapshotOf, hasChanged };
})(typeof self !== 'undefined' ? self : globalThis);
