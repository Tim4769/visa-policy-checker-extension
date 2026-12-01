/*
 * Visa Policy Checker: travelers and their documents (runs after rules.js).
 * A document is { kind, country, expires, isOn }. No document numbers are
 * stored. Turning a document off keeps it, so combinations are easy to test.
 */
(function (root) {
  'use strict';

  const VPC = root.VPC;
  const KINDS = {
    visa: { label: 'visa', suffix: '' },
    residence: { label: 'residence permit', suffix: '_RES' },
    permanent: { label: 'permanent residence', suffix: '_PR' }
  };
  const AREA = 'SCHENGEN';
  const PASSPORT_MARGIN_MONTHS = 6;

  // A visa from any Schengen country counts for the whole area.
  function areaOf(country) {
    return VPC.SCHENGEN.has(country) ? AREA : country;
  }

  function documentId(document) {
    return areaOf(document.country) + KINDS[document.kind].suffix;
  }

  function countryLabel(country) {
    const short = { [AREA]: 'Schengen', US: 'U.S.', GB: 'UK' };
    return short[country] || VPC.countryName(country).replace(/^the /, '');
  }

  function documentLabel(document) {
    if (document.kind === 'permanent' && document.country === 'US') {
      return 'U.S. green card';
    }
    return `${countryLabel(document.country)} ${KINDS[document.kind].label}`;
  }

  function today() {
    const now = new Date();
    const local = now.getTime() - now.getTimezoneOffset() * 60 * 1000;
    return new Date(local).toISOString().slice(0, 10);
  }

  // Dates are YYYY-MM-DD, so they compare correctly as text.
  function isValidOn(document, date) {
    return document.isOn && (!document.expires || document.expires >= date);
  }

  function dateLabel(date) {
    return new Date(`${date}T00:00`).toLocaleDateString('en-US',
      { month: 'short', day: 'numeric', year: 'numeric' });
  }

  // The traveler as the rules see them on a date. Trips saved by an older
  // version have heldVisas and no documents.
  function on(traveler, date) {
    if (!traveler.documents) return traveler;
    const day = date || today();
    const valid = traveler.documents.filter((item) => isValidOn(item, day));
    return { ...traveler, heldVisas: valid.map(documentId) };
  }

  function addMonths(date, months) {
    const [year, month, day] = date.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0));
    const result = new Date(Date.UTC(year, month - 1 + months,
      Math.min(day, lastDay.getUTCDate())));
    return result.toISOString().slice(0, 10);
  }

  // Passport problems on a travel date, as checklist lines.
  function warnings(traveler, date) {
    const day = date || today();
    const expires = traveler.passportExpires;
    if (!expires || expires >= addMonths(day, PASSPORT_MARGIN_MONTHS)) {
      return [];
    }
    if (expires < day) {
      return [{
        tone: 'danger', todo: 'Renew your passport',
        reason: `It expires ${dateLabel(expires)}, before this trip.`
      }];
    }
    return [{
      tone: 'warn', todo: 'Check your passport expiration',
      reason: `It expires ${dateLabel(expires)}. Some countries want six ` +
        'more months.'
    }];
  }

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function newDocument(kind, country, expires) {
    return { kind, country, expires: expires || '', isOn: true };
  }

  function newTraveler(name) {
    return {
      id: newId(), name, passport: '', passportExpires: '', residence: '',
      documents: []
    };
  }

  function natasha() {
    return {
      ...newTraveler('Natasha Belova'), passport: 'BY', residence: 'US',
      documents: [newDocument('visa', 'US')]
    };
  }

  function copyOf(traveler) {
    return {
      ...traveler, id: newId(), name: `${traveler.name} copy`,
      documents: traveler.documents.map((item) => ({ ...item }))
    };
  }

  // The single profile kept by versions before 0.6.0.
  function fromOldProfile(profile) {
    const isNatasha = profile.example === 'natasha';
    return {
      ...newTraveler(isNatasha ? 'Natasha Belova' : 'Me'),
      passport: profile.passport, residence: profile.residence,
      documents: (profile.heldVisas || []).map((id) => id === 'US_PR'
        ? newDocument('permanent', 'US') : newDocument('visa', id))
    };
  }

  function isReady(traveler) {
    return !!traveler && !!traveler.passport && !!traveler.residence;
  }

  root.VPCTravelers = {
    AREA, KINDS, areaOf, documentId, documentLabel, dateLabel, on, warnings,
    newDocument, newTraveler, natasha, copyOf, fromOldProfile, isReady
  };
})(typeof self !== 'undefined' ? self : globalThis);
