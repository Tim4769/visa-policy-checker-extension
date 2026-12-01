/*
 * Visa Policy Checker: places with their own entry rules that the dataset
 * does not list (runs before rules.js). Official pages read 30 Nov 2026.
 */
(function (root) {
  'use strict';

  // No passport check between these and the country they map to.
  const BORDER_AREA = { PR: 'US', JE: 'GB', GG: 'GB', IM: 'GB' };
  // These follow the entry rules, and accept the visas, of another country.
  const SAME_ENTRY = {
    ...BORDER_AREA, VI: 'US', GU: 'US', MP: 'US', CC: 'AU', CX: 'AU', NF: 'AU'
  };
  const codes = (text) => new Set(text.split(' '));
  const DANISH = codes('GL FO');
  const FRENCH = codes('GP MQ GF RE YT PF NC WF PM BL MF TF');
  const DUTCH = codes('AW CW SX BQ');

  const link = (label, url) => ({ label, url });
  const JERSEY = link('Government of Jersey',
    'https://www.gov.je/Travel/InformationAdvice/Visitors/Pages/VisaPassportRequirements.aspx');
  const GREENLAND = link('New to Denmark: Faroe Islands and Greenland',
    'https://nyidanmark.dk/en-GB/News-Front-Page/2026/03/New-access-to-entry-to-the-Faroe-Islands-and-Greenland-for-third-country-nationals');
  const FRANCE = link('France-Visas',
    'https://france-visas.gouv.fr/en/web/france-visas/');
  const CARIBBEAN = link('NetherlandsWorldwide: Caribbean visa',
    'https://www.netherlandsworldwide.nl/caribbean-visa/visa-needed-caribbean');
  const SAMOA = link('American Samoa Legal Affairs',
    'https://legalaffairs.as.gov/visa-entry');
  const AIRLINES = link('IATA Travel Centre',
    'https://www.iatatravelcentre.com/');

  // Places whose rules are not here yet: where to look them up.
  const OFFICIAL_SITE = {
    BM: link('Government of Bermuda', 'https://www.gov.bm/'),
    KY: link('Cayman Islands Government', 'https://www.gov.ky/'),
    VG: link('Government of the Virgin Islands', 'https://bvi.gov.vg/'),
    TC: link('Turks and Caicos Islands Government', 'https://gov.tc/'),
    AI: link('Government of Anguilla', 'https://www.gov.ai/'),
    MS: link('Government of Montserrat', 'https://www.gov.ms/'),
    FK: link('Falkland Islands Government', 'https://www.falklands.gov.fk/'),
    SH: link('St Helena Government', 'https://www.sainthelena.gov.sh/'),
    GI: link('Government of Gibraltar', 'https://www.gibraltar.gov.gi/'),
    CK: link('Cook Islands Foreign Affairs', 'https://mfai.gov.ck/'),
    NU: link('Government of Niue', 'https://www.gov.nu/')
  };
  const SAME_ENTRY_SITE = { JE: JERSEY, GG: JERSEY, IM: JERSEY };

  // From the NetherlandsWorldwide page.
  const CARIBBEAN_FREE = codes('AL AD AG AR AU AT BS BB BE BZ BA BR BN BG CA ' +
    'CL CO CR HR CY CZ DK DM EC SV EE FI FR DE GR GD GT GY HN HK HU IS IE IL ' +
    'IT JP LV LI LT LU MO MY MT MU MX MD MC ME NL NZ NI MK NO PA PY PE PL PT ' +
    'RO SM RS SC SG SK SI KR ES KN LC VC SR SE CH TW TT UA AE GB US UY VA');
  const CARIBBEAN_WITH_US_VISA = codes('BO CN CU DO HT IN JM VE');
  const CARIBBEAN_EXEMPTING = ['SCHENGEN_RES', 'SCHENGEN_PR', 'GB_RES', 'GB_PR',
    'IE_RES', 'IE_PR', 'US_RES', 'US_PR', 'CA_RES', 'CA_PR'];
  const MULTIPLE_ENTRY_VISAS = ['SCHENGEN', 'GB', 'IE'];

  function official(status, detail, source, extra) {
    return { status, detail, source, basis: 'official', ...extra };
  }

  function danish(traveler, country, denmark, name) {
    if (['SCHENGEN_RES', 'SCHENGEN_PR'].some((id) => traveler.held.has(id))) {
      return official('visa_free', 'A residence permit from a Schengen country ' +
        'is enough.', GREENLAND);
    }
    if (denmark && denmark.status !== 'visa_free') {
      return official('visa_required', `A Danish or Schengen visa does not ` +
        `cover ${name}. You need a visa marked valid for it.`, GREENLAND);
    }
    return {
      status: 'visa_free', source: GREENLAND, basis: 'summary',
      detail: `Nationals who do not need a visa for Denmark do not need one ` +
        `for ${name}.`
    };
  }

  function french(traveler, country, france, name) {
    if (traveler.passport === 'FR') {
      return { status: 'visa_free', detail: 'French citizens can enter.',
        source: FRANCE, basis: 'summary' };
    }
    if (france && france.status === 'visa_free') {
      return { status: 'likely_free', source: FRANCE, basis: 'summary',
        detail: `You do not need a visa for mainland France. ${name} has its ` +
          'own rules, which are usually similar, so confirm.' };
    }
    return { status: 'visa_required', source: FRANCE, basis: 'summary',
      detail: `A Schengen visa does not cover ${name}. You need a visa for ` +
        'the French overseas territories.' };
  }

  function dutch(traveler, country, unused, name) {
    const { passport, held } = traveler;
    const isFree = passport === 'JM' ? country === 'CW'
      : passport === 'GY' ? country !== 'SX' : CARIBBEAN_FREE.has(passport);
    if (isFree) {
      return official('visa_free',
        `Your nationality does not need a visa for ${name}.`, CARIBBEAN);
    }
    if (CARIBBEAN_EXEMPTING.some((id) => held.has(id))) {
      return official('visa_free',
        'A residence permit you hold replaces the visa.', CARIBBEAN);
    }
    const hasUsVisa = (held.has('US') || held.has('CA')) &&
      (CARIBBEAN_WITH_US_VISA.has(passport) || passport === 'GY');
    if (hasUsVisa || MULTIPLE_ENTRY_VISAS.some((id) => held.has(id))) {
      return official('visa_free_conditional',
        'A visa you hold replaces this one if it allows multiple entries.',
        CARIBBEAN);
    }
    return official('visa_required', `You need a Caribbean visa for ${name}.`,
      CARIBBEAN);
  }

  function samoa(traveler) {
    if (traveler.passport === 'US') {
      return official('visa_free', 'U.S. citizens do not need a visitor ' +
        'permit. Check the ID you need.', SAMOA);
    }
    return official('eta_required', 'American Samoa has its own visitor ' +
      'permit. Apply at least 72 hours ahead, not counting weekends and ' +
      'holidays.', SAMOA, { authName: 'American Samoa visitor permit' });
  }

  function lookUp(country, name) {
    return {
      status: 'check_entry', basis: 'lookup',
      source: OFFICIAL_SITE[country] || AIRLINES,
      detail: `${name} sets its own entry rules, and they are not in this ` +
        'prototype. Look up your passport on the official site.'
    };
  }

  // datasetFor(country) gives the dataset's answer for this traveler.
  function entry(traveler, country, name, datasetFor) {
    if (DANISH.has(country)) {
      return danish(traveler, country, datasetFor('DK'), name);
    }
    if (FRENCH.has(country)) {
      return french(traveler, country, datasetFor('FR'), name);
    }
    if (DUTCH.has(country)) return dutch(traveler, country, null, name);
    if (country === 'AS') return samoa(traveler);
    return lookUp(country, name);
  }

  function borderArea(country) { return BORDER_AREA[country] || country; }
  function entryCountry(country) { return SAME_ENTRY[country] || country; }

  root.VPCTerritories = {
    DUTCH, CARIBBEAN, SAME_ENTRY_SITE, entry, borderArea, entryCountry
  };
})(typeof self !== 'undefined' ? self : globalThis);
