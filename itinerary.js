/*
 * Visa Policy Checker: reads the flights in a chosen itinerary.
 * A leg is one flight: { from, to }. A slice is one direction of a trip: a
 * list of legs. A round trip has two slices.
 */
(function (root) {
  'use strict';

  const MAX_ANCESTORS = 14;
  const MAX_CARD_CHARACTERS = 4000;
  const MAX_CARD_SLICES = 2;
  const STOPS_PATTERN = /\b(\d)\s+stops?\b|\bnon-?stop\b/gi;
  const PAIR_PATTERN = /\b([A-Z]{3})\s*[–—-]\s*([A-Z]{3})\b/g;
  const TIMED_AIRPORT_PATTERN = /\d{1,2}:\d{2}[^\n]*\(([A-Z]{3})\)/g;

  function legsFromCodes(codes) {
    return codes.slice(1).map((to, i) => ({ from: codes[i], to }));
  }

  function firstAirport(slice) { return slice[0].from; }
  function lastAirport(slice) { return slice[slice.length - 1].to; }

  // Google Flights puts every selected flight in the link's "tfs" value.
  function slicesFromLink(href) {
    let decoded;
    try {
      const encoded = new URL(href).searchParams.get('tfs') || '';
      decoded = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    } catch (error) {
      return [];
    }
    // A direction starts with its date and then, if chosen, its first leg (").
    const directions =
      decoded.split(/\x12\n\d{4}-\d{2}-\d{2}(?=["j])/).slice(1);
    const legPattern =
      /\n\x03([A-Z]{3})\x12\n(\d{4}-\d{2}-\d{2})\x1a\x03([A-Z]{3})/g;
    return directions
      .map((part) => [...part.matchAll(legPattern)]
        .map(([, from, date, to]) => ({ from, to, date })))
      .filter((slice) => slice.length > 0);
  }

  // Opened flight details list "4:30 PM ... (YYZ)" for every takeoff and
  // landing, so consecutive airports pair up into legs.
  function sliceFromDetails(text, isAirport) {
    const codes = [...text.matchAll(TIMED_AIRPORT_PATTERN)]
      .map((match) => match[1]).filter(isAirport);
    if (codes.length < 2 || codes.length % 2 !== 0) return null;
    const legs = [];
    for (let i = 0; i < codes.length; i += 2) {
      legs.push({ from: codes[i], to: codes[i + 1] });
    }
    return legs[0].from === lastAirport(legs) ? null : legs;
  }

  function airportPairs(text, isAirport) {
    return [...text.matchAll(PAIR_PATTERN)]
      .map((match) => [match[1], match[2]])
      .filter((pair) => pair.every(isAirport) && pair[0] !== pair[1]);
  }

  // Summary rows: "YYZ–DEL 2 stops CDG, AMS" or "1 stop BOS ... YYZ - DEL".
  function slicesFromSummary(text, route, isAirport) {
    const matches = [...text.matchAll(STOPS_PATTERN)];
    let incomplete = false;
    const slices = matches.map((match, i) => {
      const stopCount = Number(match[1] || 0);
      const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
      const start = i > 0 ? matches[i - 1].index : 0;
      const after = text.slice(match.index, end);
      const before = text.slice(start, match.index);
      const pairsAfter = airportPairs(after, isAirport);
      const pairsBefore = i === 0 ? airportPairs(before, isAirport) : [];
      // Only the first direction may be assumed from the search. Another one
      // must be named, or the next result would look like a return flight.
      const searched = i === 0 ? [route.from, route.to] : null;
      const ends = pairsAfter.pop() || pairsBefore.pop() || searched;
      if (!ends) return null;
      const [from, to] = ends;
      const stops = [...after.matchAll(/\b[A-Z]{3}\b/g)].map((m) => m[0])
        .filter((code) => isAirport(code) && code !== from && code !== to)
        .slice(0, stopCount);
      if (stops.length < stopCount) incomplete = true;
      return legsFromCodes([from, ...stops, to]);
    });
    return { slices: slices.filter(Boolean), incomplete };
  }

  function slicesFromCard(text, route, isAirport) {
    const details = sliceFromDetails(text, isAirport);
    if (details) return { slices: [details], incomplete: false };
    return slicesFromSummary(text, route, isAirport);
  }

  function isRoundTrip(slices) {
    return slices.length === MAX_CARD_SLICES &&
      firstAirport(slices[0]) === lastAirport(slices[1]) &&
      lastAirport(slices[0]) === firstAirport(slices[1]);
  }

  function looksLikeFlight(text) {
    return /\d{1,2}:\d{2}/.test(text) &&
      /\b\d\s+stops?\b|\bnon-?stop\b|\blayover\b/i.test(text);
  }

  // Climb from the clicked element to the flight it belongs to. Keep the
  // smallest match, unless a bigger one adds that flight's return direction.
  function flightAround(element, route, isAirport) {
    let best = null;
    let node = element;
    for (let i = 0; node && i < MAX_ANCESTORS; i++, node = node.parentElement) {
      const text = node.innerText || node.textContent || '';
      if (text.length > MAX_CARD_CHARACTERS) break;
      if (!looksLikeFlight(text)) continue;
      const found = slicesFromCard(text, route, isAirport);
      if (found.slices.length === 1 && !best) best = found;
      else if (isRoundTrip(found.slices)) return found;
      else if (found.slices.length > MAX_CARD_SLICES) break;
    }
    return best;
  }

  function sameDirection(a, b, countryOf) {
    return countryOf(firstAirport(a)) === countryOf(firstAirport(b)) &&
      countryOf(lastAirport(a)) === countryOf(lastAirport(b));
  }

  // Flights in the link are certain. A clicked flight only fills in a
  // direction the link does not have yet.
  function combine(linkSlices, clicked, route, countryOf) {
    const outbound = linkSlices[0] || [{ from: route.from, to: route.to }];
    const returning =
      [{ from: lastAirport(outbound), to: firstAirport(outbound) }];
    const slices = [...linkSlices];
    for (const slice of clicked ? clicked.slices : []) {
      const fits = slices.length === 0
        ? sameDirection(slice, outbound, countryOf)
        : slices.length === 1 && sameDirection(slice, returning, countryOf);
      if (fits) slices.push(slice);
    }
    const usedClick = slices.length > linkSlices.length;
    return { slices, incomplete: usedClick && clicked.incomplete };
  }

  root.VPCItinerary = {
    legsFromCodes, firstAirport, lastAirport, slicesFromLink, slicesFromCard,
    flightAround, combine
  };
})(typeof self !== 'undefined' ? self : globalThis);
