/*
 * Visa Policy Checker: prototype rules engine.
 * Shared by the side panel (loaded as a <script>) and the background worker (importScripts).
 *
 * PROTOTYPE DATA: a small hand-written sample covering short tourist visits to five
 * destinations. It has not been verified against current law and must not be relied on
 * for real travel. Each result links to the official source to confirm.
 */
(function (root) {
  'use strict';

  const PASSPORT_ADJ = {
    US: 'U.S.', JP: 'Japanese', GB: 'British', CA: 'Canadian',
    MX: 'Mexican', CN: 'Chinese', IN: 'Indian', KR: 'South Korean', BY: 'Belarusian'
  };

  // Airport / metro codes -> [city, country]. Metro codes come first so city-name lookups prefer them.
  const AIRPORTS = {
    // Metro codes that are not airports of their own
    MOW: ['Moscow', 'RU'], RIO: ['Rio de Janeiro', 'BR'], JKT: ['Jakarta', 'ID'],
    BUH: ['Bucharest', 'RO'], REK: ['Reykjavik', 'IS'], TCI: ['Tenerife', 'ES'],
    YEA: ['Edmonton', 'CA'], DTT: ['Detroit', 'US'], SPK: ['Sapporo', 'JP'],
    BHZ: ['Belo Horizonte', 'BR'], MMA: ['Malmo', 'SE'], IEV: ['Kyiv', 'UA'],
    EAP: ['Basel', 'CH'], IZM: ['Izmir', 'TR'],
    // United States
    NYC: ['New York', 'US'], JFK: ['New York', 'US'], LGA: ['New York', 'US'], EWR: ['Newark', 'US'],
    WAS: ['Washington', 'US'], IAD: ['Washington', 'US'], DCA: ['Washington', 'US'],
    CHI: ['Chicago', 'US'], ORD: ['Chicago', 'US'], MDW: ['Chicago', 'US'],
    PIT: ['Pittsburgh', 'US'], BOS: ['Boston', 'US'], PHL: ['Philadelphia', 'US'], BWI: ['Baltimore', 'US'],
    ATL: ['Atlanta', 'US'], CLT: ['Charlotte', 'US'], RDU: ['Raleigh', 'US'], BNA: ['Nashville', 'US'],
    MIA: ['Miami', 'US'], FLL: ['Fort Lauderdale', 'US'], MCO: ['Orlando', 'US'], TPA: ['Tampa', 'US'],
    DTW: ['Detroit', 'US'], CLE: ['Cleveland', 'US'], CMH: ['Columbus', 'US'], MSP: ['Minneapolis', 'US'],
    STL: ['St. Louis', 'US'], DFW: ['Dallas', 'US'], IAH: ['Houston', 'US'], AUS: ['Austin', 'US'],
    SAT: ['San Antonio', 'US'], MSY: ['New Orleans', 'US'], DEN: ['Denver', 'US'], SLC: ['Salt Lake City', 'US'],
    PHX: ['Phoenix', 'US'], LAS: ['Las Vegas', 'US'], LAX: ['Los Angeles', 'US'], SAN: ['San Diego', 'US'],
    SFO: ['San Francisco', 'US'], SJC: ['San Jose', 'US'], OAK: ['Oakland', 'US'], SEA: ['Seattle', 'US'],
    PDX: ['Portland', 'US'], HNL: ['Honolulu', 'US'], ANC: ['Anchorage', 'US'], SJU: ['San Juan', 'PR'],
    // Canada
    YTO: ['Toronto', 'CA'], YYZ: ['Toronto', 'CA'], YMQ: ['Montreal', 'CA'], YUL: ['Montreal', 'CA'],
    YVR: ['Vancouver', 'CA'], YYC: ['Calgary', 'CA'], YEG: ['Edmonton', 'CA'], YOW: ['Ottawa', 'CA'], YHZ: ['Halifax', 'CA'],
    // Mexico, Caribbean, Central and South America
    MEX: ['Mexico City', 'MX'], CUN: ['Cancun', 'MX'], GDL: ['Guadalajara', 'MX'], MTY: ['Monterrey', 'MX'],
    SJD: ['Los Cabos', 'MX'], PVR: ['Puerto Vallarta', 'MX'], TIJ: ['Tijuana', 'MX'],
    NAS: ['Nassau', 'BS'], MBJ: ['Montego Bay', 'JM'], PUJ: ['Punta Cana', 'DO'], SJO: ['San José', 'CR'],
    PTY: ['Panama City', 'PA'], BOG: ['Bogotá', 'CO'], LIM: ['Lima', 'PE'], SCL: ['Santiago', 'CL'],
    SAO: ['São Paulo', 'BR'], GRU: ['São Paulo', 'BR'], GIG: ['Rio de Janeiro', 'BR'], BUE: ['Buenos Aires', 'AR'], EZE: ['Buenos Aires', 'AR'],
    // United Kingdom and Ireland
    LON: ['London', 'GB'], LHR: ['London', 'GB'], LGW: ['London', 'GB'], STN: ['London', 'GB'], LTN: ['London', 'GB'],
    LCY: ['London', 'GB'], MAN: ['Manchester', 'GB'], BHX: ['Birmingham', 'GB'], EDI: ['Edinburgh', 'GB'],
    GLA: ['Glasgow', 'GB'], DUB: ['Dublin', 'IE'],
    // Europe
    PAR: ['Paris', 'FR'], CDG: ['Paris', 'FR'], ORY: ['Paris', 'FR'], NCE: ['Nice', 'FR'],
    BER: ['Berlin', 'DE'], FRA: ['Frankfurt', 'DE'], MUC: ['Munich', 'DE'], AMS: ['Amsterdam', 'NL'],
    BRU: ['Brussels', 'BE'], MAD: ['Madrid', 'ES'], BCN: ['Barcelona', 'ES'], LIS: ['Lisbon', 'PT'],
    ROM: ['Rome', 'IT'], FCO: ['Rome', 'IT'], MIL: ['Milan', 'IT'], MXP: ['Milan', 'IT'],
    ZRH: ['Zurich', 'CH'], GVA: ['Geneva', 'CH'], VIE: ['Vienna', 'AT'], PRG: ['Prague', 'CZ'],
    WAW: ['Warsaw', 'PL'], BUD: ['Budapest', 'HU'], ATH: ['Athens', 'GR'], CPH: ['Copenhagen', 'DK'],
    STO: ['Stockholm', 'SE'], ARN: ['Stockholm', 'SE'], OSL: ['Oslo', 'NO'], HEL: ['Helsinki', 'FI'],
    KEF: ['Reykjavik', 'IS'], VNO: ['Vilnius', 'LT'], RIX: ['Riga', 'LV'], IST: ['Istanbul', 'TR'],
    MSQ: ['Minsk', 'BY'],
    // Middle East and Africa
    DXB: ['Dubai', 'AE'], AUH: ['Abu Dhabi', 'AE'], DOH: ['Doha', 'QA'], TLV: ['Tel Aviv', 'IL'],
    CAI: ['Cairo', 'EG'], CMN: ['Casablanca', 'MA'], ADD: ['Addis Ababa', 'ET'], NBO: ['Nairobi', 'KE'],
    LOS: ['Lagos', 'NG'], JNB: ['Johannesburg', 'ZA'], CPT: ['Cape Town', 'ZA'],
    // Asia
    TYO: ['Tokyo', 'JP'], HND: ['Tokyo', 'JP'], NRT: ['Tokyo', 'JP'], OSA: ['Osaka', 'JP'], KIX: ['Osaka', 'JP'],
    ITM: ['Osaka', 'JP'], NGO: ['Nagoya', 'JP'], FUK: ['Fukuoka', 'JP'], CTS: ['Sapporo', 'JP'], OKA: ['Okinawa', 'JP'],
    SEL: ['Seoul', 'KR'], ICN: ['Seoul', 'KR'], GMP: ['Seoul', 'KR'], PUS: ['Busan', 'KR'], CJU: ['Jeju', 'KR'],
    BJS: ['Beijing', 'CN'], PEK: ['Beijing', 'CN'], PKX: ['Beijing', 'CN'], SHA: ['Shanghai', 'CN'], PVG: ['Shanghai', 'CN'],
    CAN: ['Guangzhou', 'CN'], SZX: ['Shenzhen', 'CN'], CTU: ['Chengdu', 'CN'], TFU: ['Chengdu', 'CN'],
    HGH: ['Hangzhou', 'CN'], XIY: ["Xi'an", 'CN'], CKG: ['Chongqing', 'CN'],
    HKG: ['Hong Kong', 'HK'], TPE: ['Taipei', 'TW'],
    DEL: ['Delhi', 'IN'], BOM: ['Mumbai', 'IN'], BLR: ['Bengaluru', 'IN'], MAA: ['Chennai', 'IN'],
    HYD: ['Hyderabad', 'IN'], CCU: ['Kolkata', 'IN'],
    SIN: ['Singapore', 'SG'], BKK: ['Bangkok', 'TH'], KUL: ['Kuala Lumpur', 'MY'], MNL: ['Manila', 'PH'],
    CGK: ['Jakarta', 'ID'], DPS: ['Bali', 'ID'], SGN: ['Ho Chi Minh City', 'VN'], HAN: ['Hanoi', 'VN'],
    // Oceania
    SYD: ['Sydney', 'AU'], MEL: ['Melbourne', 'AU'], AKL: ['Auckland', 'NZ']
  };

  // Display names that read better than the airport dataset's names.
  const COUNTRY_NAMES = {
    US: 'United States', JP: 'Japan', GB: 'United Kingdom', CA: 'Canada',
    MX: 'Mexico', CN: 'China', IN: 'India', KR: 'South Korea', BY: 'Belarus',
    BS: 'the Bahamas', JM: 'Jamaica', DO: 'the Dominican Republic', CR: 'Costa Rica', PA: 'Panama',
    CO: 'Colombia', PE: 'Peru', CL: 'Chile', BR: 'Brazil', AR: 'Argentina', IE: 'Ireland',
    FR: 'France', DE: 'Germany', NL: 'the Netherlands', BE: 'Belgium', ES: 'Spain', PT: 'Portugal',
    IT: 'Italy', CH: 'Switzerland', AT: 'Austria', CZ: 'Czechia', PL: 'Poland', HU: 'Hungary',
    GR: 'Greece', DK: 'Denmark', SE: 'Sweden', NO: 'Norway', FI: 'Finland', IS: 'Iceland',
    LT: 'Lithuania', LV: 'Latvia', TR: 'Türkiye', AE: 'the United Arab Emirates', QA: 'Qatar',
    IL: 'Israel', EG: 'Egypt', MA: 'Morocco', ET: 'Ethiopia', KE: 'Kenya', NG: 'Nigeria',
    ZA: 'South Africa', HK: 'Hong Kong', TW: 'Taiwan', SG: 'Singapore', TH: 'Thailand',
    MY: 'Malaysia', PH: 'the Philippines', ID: 'Indonesia', VN: 'Vietnam', AU: 'Australia', NZ: 'New Zealand'
  };

  // ---- Full airport list (airports-data.js, generated from OurAirports) ----
  // AIRPORTS above stays as hand-picked overrides: metro codes (NYC, LON, TYO) and nicer city names.
  const DATA_AIRPORTS = {}; // code -> [city, country, size L/M/S]
  const dataLines = typeof root.VPC_AIRPORT_DATA === 'string' ? root.VPC_AIRPORT_DATA.split('\n') : [];
  for (const line of dataLines) {
    const [code, city, cc, size] = line.split('|');
    if (code && cc) DATA_AIRPORTS[code] = [city.replace(/\s*\(.*$/, ''), cc, size]; // "Paris (Roissy…)" -> "Paris"
  }
  const DATA_COUNTRIES = root.VPC_COUNTRY_DATA || {};

  // Lower case, no accents, no "(…)" or ", state" part: "São Paulo (Guarulhos)" -> "sao paulo".
  function normCity(text) {
    return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, '\'').toLowerCase()
      .replace(/\s*\(.*$/, '').trim();
  }

  // City name -> code. Hand-picked list first (so "tokyo" -> TYO, "london" -> LON), then
  // large airports, then medium, then small, so a shared name goes to the biggest airport.
  const CITY_INDEX = { 'new delhi': 'DEL', 'sao paulo': 'SAO', 'bogota': 'BOG', 'san jose': 'SJC', 'tel aviv-yafo': 'TLV' };
  for (const [code, [city]] of Object.entries(AIRPORTS)) {
    const key = normCity(city);
    if (!(key in CITY_INDEX)) CITY_INDEX[key] = code;
  }
  for (const size of ['L', 'M', 'S']) {
    for (const [code, [city, , s]] of Object.entries(DATA_AIRPORTS)) {
      if (s !== size) continue;
      const key = normCity(city);
      if (key.length >= 3 && !(key in CITY_INDEX)) CITY_INDEX[key] = code;
    }
  }

  // For free text (tab titles), only look for well-known cities, and skip names that are
  // also everyday words, so "have a nice day" isn't read as Nice, France.
  const CITY_SKIP = new Set(['nice', 'bali', 'columbus', 'austin', 'lagos', 'victoria', 'reno', 'buffalo', 'kona',
    'madison', 'midland', 'aspen', 'vail', 'regina', 'charleston', 'providence', 'rochester', 'lexington', 'mobile',
    'page', 'eagle', 'hope', 'bath', 'union', 'orange', 'normal', 'delta', 'best', 'price', 'paradise', 'female', 'male']);
  const famous = new Set(Object.values(AIRPORTS).map(([city]) => normCity(city)));
  for (const [city, , size] of Object.values(DATA_AIRPORTS)) if (size === 'L') famous.add(normCity(city));
  const CITY_PATTERNS = [...famous]
    .filter((n) => n.length >= 4 && !CITY_SKIP.has(n) && n in CITY_INDEX)
    .sort((a, b) => b.length - a.length) // longer first, so "new delhi" beats "delhi"
    .map((name) => [new RegExp(`(^|[^a-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`), CITY_INDEX[name]]);

  const SCHENGEN = new Set(('AT BE BG HR CZ DK EE FI FR DE GR HU IS IT LV LI LT ' +
    'LU MT NL NO PL PT RO SK SI ES SE CH').split(' '));

  const L = (label, url) => ({ label, url });

  // Japan's eVISA depends on where the traveler lives. From the official page
  // read on 30 November 2026 (page dated 15 May 2026).
  const JAPAN_EVISA_PAGE = L('Japan: the JAPAN eVISA system', 'https://www.mofa.go.jp/j_info/visit/visa/visaonline.html');
  const JAPAN_ONLINE = new Set(['AU', 'BR', 'KH', 'CA', 'SA', 'ZA', 'TW', 'GB', 'US']);
  const JAPAN_BY_AGENCY = new Set(['HK', 'IN', 'ID', 'MO', 'MN', 'KR', 'SG', 'AE']);
  const JAPAN_OWN_NATIONALS = new Set(['CN', 'PH', 'VN']);

  function japanVisa(p, residence) {
    const answer = (status, detail, because) =>
      ({ status, detail, because, basis: 'official', source: JAPAN_EVISA_PAGE });
    const home = { US: 'the U.S.', GB: 'the UK' }[residence] || countryName(residence);
    if (JAPAN_ONLINE.has(residence)) {
      return answer('evisa_required',
        `People living in ${home} can apply for a Japan eVISA online for tourism.`,
        `You live in ${home}, so you can apply online.`);
    }
    if (JAPAN_BY_AGENCY.has(residence) || (JAPAN_OWN_NATIONALS.has(p) && p === residence)) {
      return answer('evisa_required',
        'The eVISA application goes through an accredited agency where you live. Some nationalities need a packaged tour.',
        `You live in ${home}, so you apply through an agency.`);
    }
    return answer('visa_required',
      'Japan\'s eVISA is not open to people living where you do. Apply at the Japanese embassy or consulate that covers your home.');
  }

  // What the dataset cannot express: official pages, the name of an online
  // authorization, and visas that change the answer (exceptions). The
  // exceptions for Canada and Mexico are hand-written and not checked against
  // the official pages.
  const DESTINATIONS = {
    JP: {
      version: 1,
      source: L('Japan Ministry of Foreign Affairs', 'https://www.mofa.go.jp/j_info/visit/visa/index.html'),
      links: {
        visa_free: [L('Check the visa-exemption list', 'https://www.mofa.go.jp/j_info/visit/visa/short/novisa.html')],
        visa_required: [],
        evisa_required: []
      },
      exceptions(p, held, residence) { return japanVisa(p, residence); }
    },
    GB: {
      version: 1, etaName: 'UK ETA',
      source: L('GOV.UK: Check if you need a UK visa', 'https://www.gov.uk/check-uk-visa'),
      links: {
        eta_required: [L('Apply for an ETA', 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta')],
        visa_required: [L('Read about the Standard Visitor visa', 'https://www.gov.uk/standard-visitor')]
      }
    },
    CA: {
      version: 1, etaName: 'Canada eTA',
      source: L('Government of Canada: What you need to enter Canada', 'https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/entry-requirements-country.html'),
      links: {
        eta_required: [L('Apply for an eTA', 'https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/eta.html')],
        visa_required: [L('Read about the visitor visa', 'https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/about-visitor-visa.html')]
      },
      exceptions(p, held) {
        if (held.has('US_PR')) {
          return {
            status: 'visa_free_conditional',
            detail: 'Lawful permanent residents of the U.S. generally do not need a visa or eTA, but must carry their passport and a valid green card.'
          };
        }
        if (p === 'MX' && (held.has('US') || held.has('CA'))) {
          return {
            status: 'eta_required',
            detail: 'Mexican citizens flying to Canada can use an eTA instead of a visa if they hold a valid U.S. nonimmigrant visa or held a Canadian visa in the last 10 years.'
          };
        }
        return null;
      }
    },
    MX: {
      version: 1,
      source: L('Government of Mexico: Consular services', 'https://consulmex.sre.gob.mx/'),
      links: {},
      exceptions(p, held) {
        if (!['US', 'US_PR', 'CA', 'GB', 'JP', 'SCHENGEN'].some((id) => held.has(id))) return null;
        return {
          status: 'visa_free_conditional',
          detail: 'Mexico generally accepts a valid visa (or permanent residence) from the U.S., Canada, Japan, the UK or the Schengen Area in place of a Mexican visa for short visits. It must be valid for your whole stay.'
        };
      }
    },
    US: {
      version: 1, etaName: 'U.S. ESTA',
      source: L('U.S. Department of State: Visitor visa', 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visitor.html'),
      links: {
        eta_required: [L('Apply for ESTA', 'https://esta.cbp.dhs.gov/')],
        visa_free: [L('CBP travel guidance', 'https://www.cbp.gov/travel')]
      }
    }
  };
  const NO_DETAILS = { links: {}, exceptions: null };

  // ---- Third-party dataset for every passport and destination (visa-data.js) ----
  const VISA_DESTS = typeof root.VPC_VISA_DESTS === 'string' ? root.VPC_VISA_DESTS.split(',') : [];
  const VISA_DEST_INDEX = {};
  VISA_DESTS.forEach((d, i) => { VISA_DEST_INDEX[d] = i; });
  const VISA_ROWS = {};
  for (const [pp, row] of Object.entries(root.VPC_VISA_DATA || {})) VISA_ROWS[pp] = row.split(',');
  const NEEDS_SOMETHING = new Set(['visa_required', 'evisa_required', 'eta_required']);

  function datasetToken(p, d) {
    const row = VISA_ROWS[p];
    const i = VISA_DEST_INDEX[d];
    return row && i !== undefined ? row[i] || null : null;
  }

  function who(p) {
    return PASSPORT_ADJ[p] ? `${PASSPORT_ADJ[p]} passport holders` : `People with a passport from ${countryName(p)}`;
  }

  function fromDataset(p, d) {
    const tok = datasetToken(p, d);
    if (!tok || tok === '-') return null;
    const dn = countryName(d);
    const steps = [
      L('Check with the IATA Travel Centre (used by airlines)', 'https://www.iatatravelcentre.com/'),
      L('Compare on Passport Index', 'https://www.passportindex.org/travel-visa-checker/')
    ];
    let r;
    if (/^\d+$/.test(tok)) r = { status: 'visa_free', detail: `${who(p)} can visit ${dn} without a visa for up to ${tok} days.`, days: Number(tok) };
    else if (tok === 'F') r = { status: 'visa_free', detail: `${who(p)} can visit ${dn} without a visa.` };
    else if (tok === 'A') r = { status: 'visa_on_arrival', detail: `${who(p)} can get a visa on arrival in ${dn}. Expect a fee and some paperwork at the airport.` };
    else if (tok === 'E') r = { status: 'evisa_required', detail: `${who(p)} need an e-visa for ${dn}, applied for online before travel.` };
    else if (tok === 'T') r = { status: 'eta_required', detail: `${who(p)} need an electronic travel authorization for ${dn} before travel. It is usually a short online form.` };
    else if (tok === 'R') r = { status: 'visa_required', detail: `${who(p)} need a visa for ${dn} before travel, usually from an embassy or consulate.` };
    else if (tok === 'N') r = { status: 'no_admission', detail: `${who(p)} are not currently admitted to ${dn} for regular visits.` };
    else return null;
    r.steps = steps;
    r.basis = 'dataset';
    return r;
  }

  // All passports the extension can handle, for the profile dropdowns, sorted by name.
  function passportOptions() {
    return Object.keys(VISA_ROWS).map((c) => [c, countryName(c).replace(/^the /, '')]).sort((a, b) => a[1].localeCompare(b[1]));
  }

  function passportLabel(p) {
    return PASSPORT_ADJ[p] ? `${PASSPORT_ADJ[p]} passport` : `Passport from ${countryName(p)}`;
  }

  function countryName(code) { return COUNTRY_NAMES[code] || DATA_COUNTRIES[code] || code || 'Unknown'; }

  function normalizeCode(code) {
    return String(code || '').trim().toUpperCase().slice(0, 3);
  }

  // "@MC" stands for a country typed by name that has no airport.
  function airportInfo(code) {
    const c = normalizeCode(code);
    if (c[0] === '@' && DATA_COUNTRIES[c.slice(1)]) {
      return { code: c, city: countryName(c.slice(1)), country: c.slice(1) };
    }
    const a = AIRPORTS[c] || DATA_AIRPORTS[c];
    return a ? { code: c, city: a[0], country: a[1] } : null;
  }

  const COUNTRY_ALIASES = {
    usa: 'US', us: 'US', america: 'US', uk: 'GB', england: 'GB', scotland: 'GB',
    wales: 'GB', uae: 'AE', turkey: 'TR', 'ivory coast': 'CI', holland: 'NL',
    korea: 'KR', burma: 'MM', 'czech republic': 'CZ', swaziland: 'SZ',
    macedonia: 'MK', 'cape verde': 'CV', 'east timor': 'TL', macau: 'MO',
    vatican: 'VA', palestine: 'PS', congo: 'CG', 'hong kong': 'HK'
  };

  function countryFromName(text) {
    const name = normCity(text).replace(/^the /, '');
    if (COUNTRY_ALIASES[name]) return COUNTRY_ALIASES[name];
    const names = { ...DATA_COUNTRIES, ...COUNTRY_NAMES };
    return Object.keys(names).find((country) =>
      normCity(names[country]).replace(/^the /, '') === name ||
      normCity(DATA_COUNTRIES[country]) === name);
  }

  function airportIn(country) {
    const inCountry = (airports) => Object.keys(airports)
      .filter((code) => airports[code][1] === country);
    const [known] = inCountry(AIRPORTS);
    if (known) return known;
    const bySize = inCountry(DATA_AIRPORTS).sort((a, b) =>
      'LMS'.indexOf(DATA_AIRPORTS[a][2]) - 'LMS'.indexOf(DATA_AIRPORTS[b][2]));
    return bySize[0] || `@${country}`;
  }

  // Turns what someone typed (a code, city or country) into a code, or null.
  function placeCode(text) {
    const typed = String(text || '').trim();
    if (!typed) return '';
    if (typed.length === 3 && airportInfo(typed)) return normalizeCode(typed);
    const country = countryFromName(typed);
    if (country) return airportIn(country);
    return codeFromCity(typed, true);
  }

  // lenient = the text came from a search box labeled "from"/"to", so any known city name counts
  // ("Portland", "Albuquerque, NM", "Tbilisi"). Otherwise only well-known city names inside free text.
  function codeFromCity(text, lenient) {
    const raw = String(text || '');
    if (lenient) {
      const whole = normCity(raw);
      const beforeComma = normCity(raw.split(',')[0]);
      const hit = CITY_INDEX[whole] || CITY_INDEX[beforeComma];
      if (hit) return hit;
    }
    const t = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (const [re, code] of CITY_PATTERNS) if (re.test(t)) return code;
    return null;
  }

  function headlineFor(status, destName, r) {
    const d = destName.replace(/^the /, '');
    switch (status) {
      case 'visa_required': return `${d} visa needed before travel`;
      case 'evisa_required': return `${d} e-visa needed before travel`;
      case 'visa_on_arrival': return `Visa on arrival in ${destName}`;
      case 'check_entry': return `Check entry rules for ${destName}`;
      case 'likely_free': return 'Likely no visa needed: confirm';
      case 'no_admission': return 'Entry not currently allowed for this passport';
      case 'eta_required': return `${r.authName || 'Travel authorization'} needed before travel`;
      case 'visa_free': return 'No visa needed for a short visit';
      case 'visa_free_conditional': return 'Visa may not be needed: conditions apply';
      case 'has_visa': return `Check your ${d} visa covers this trip`;
      case 'domestic': return 'Domestic flight: no visa check';
      case 'citizen': return 'Entering your own country';
      case 'resident': return 'Returning to where you live';
      case 'resident_unlisted': return 'Re-entry document needed';
      default: return 'Not covered by this prototype yet';
    }
  }

  // The document a traveler would have to get, or undefined.
  function needFor(result) {
    if (!result.destination) return undefined;
    const name = result.destinationName.replace(/^the /, '');
    const place = { US: 'U.S.', GB: 'UK' }[result.destination] || name;
    if (result.status === 'visa_required') {
      return `${SCHENGEN.has(result.destination) ? 'Schengen' : place} visa`;
    }
    if (result.status === 'evisa_required') return `${place} e-visa`;
    if (result.status !== 'eta_required') return undefined;
    return result.authName === 'Electronic travel authorization'
      ? `travel authorization for ${name}` : result.authName;
  }

  // A few words for the route line, where the stop already names the place.
  function shortFor(result) {
    if (result.status === 'visa_free' && result.days) {
      return `No visa for ${result.days} days`;
    }
    return {
      visa_required: 'Visa needed', evisa_required: 'E-visa needed',
      eta_required: `${result.authName === 'Electronic travel authorization' ? 'Travel authorization' : result.authName} needed`,
      visa_on_arrival: 'Visa on arrival', no_admission: 'Entry not allowed',
      visa_free: 'No visa needed', visa_free_conditional: 'May not need a visa',
      has_visa: 'Visa on file', domestic: 'No border check',
      citizen: 'Your country', resident: 'Where you live',
      resident_unlisted: 'Re-entry document?',
      check_entry: 'Check entry rules', likely_free: 'Likely no visa, confirm'
    }[result.status] || 'No data yet';
  }

  const TONE = {
    visa_required: 'danger', evisa_required: 'danger', no_admission: 'danger',
    eta_required: 'danger', visa_on_arrival: 'warn', visa_free_conditional: 'warn',
    visa_free: 'ok', citizen: 'ok', domestic: 'ok', has_visa: 'info', resident: 'info', resident_unlisted: 'warn', check_entry: 'warn', likely_free: 'warn', unknown: 'muted'
  };

  /**
   * profile: { passport, residence, heldVisas: [] }
   * trip:    { from, to, purpose }; connections are checked in transit.js
   * overrides (demo only): { versions: {JP: 2}, notes: {JP: '...'} }
   */
  function evaluateTrip(profile, trip, overrides) {
    overrides = overrides || {};
    const dest = airportInfo(trip.to);
    const held = new Set((profile && profile.heldVisas) || []);
    const p = profile && profile.passport;
    const holdsVisaFor = (country) =>
      held.has(country) || (SCHENGEN.has(country) && held.has('SCHENGEN'));
    const livesIn = (country) => {
      const area = SCHENGEN.has(country) ? 'SCHENGEN' : country;
      return held.has(`${area}_PR`) || held.has(`${area}_RES`);
    };

    if (!dest) {
      return finish({ status: 'unknown', destination: null, detail: `"${normalizeCode(trip.to) || '?'}" is not an airport this prototype knows yet.`, steps: [] });
    }

    const territories = root.VPCTerritories;
    const country = territories.entryCountry(dest.country);
    const D = DESTINATIONS[country];
    const destName = countryName(dest.country);
    const base = {
      destination: dest.country,
      version: (overrides.versions && overrides.versions[dest.country]) || (D ? D.version : 1),
      changeNote: (overrides.notes && overrides.notes[dest.country]) || null,
      source: territories.SAME_ENTRY_SITE[dest.country] || (D ? D.source : null)
    };

    let r;
    const origin = airportInfo(trip.from);
    const isSameArea = origin && territories.borderArea(origin.country) === territories.borderArea(dest.country);
    if (isSameArea) {
      r = {
        status: 'domestic',
        detail: `This flight stays inside ${destName}, so there is no border or visa check. Bring a valid photo ID, and if you are not a citizen, carry your passport and immigration documents too.`,
        steps: []
      };
    } else if (p && p === country) {
      r = { status: 'citizen', detail: `You are travelling on a ${PASSPORT_ADJ[p] || destName} passport into ${destName}. Bring a valid passport.`, steps: [] };
    } else if (profile && profile.residence === country && !livesIn(country) && !holdsVisaFor(country)) {
      r = {
        status: 'resident_unlisted',
        detail: `You live in ${destName}, but no valid document here lets you back in. Re-entry depends on your visa, permit or school paperwork.`,
        steps: dest.country === 'US' ? [L('CBP travel guidance', 'https://www.cbp.gov/travel')] : []
      };
    } else if ((profile && profile.residence === country) || livesIn(country)) {
      r = {
        status: 'resident',
        detail: `You live in ${destName} or hold residence there. Re-entry depends on your status documents (for example a green card, residence permit, or student visa and school paperwork), which this prototype does not check. Confirm them with your school or immigration office before you travel.`,
        steps: dest.country === 'US' ? [L('CBP travel guidance', 'https://www.cbp.gov/travel')] : []
      };
    } else if (holdsVisaFor(country)) {
      r = {
        status: 'has_visa',
        detail: `You marked a ${destName} visa as held. Confirm it is still valid on your travel dates, matches your purpose, and has entries left.`,
        steps: []
      };
      if (dest.country === 'US' && p === 'CN') {
        r.steps.push(L('Check your EVUS enrollment (10-year B visas on Chinese passports)', 'https://www.evus.gov/'));
      }
    } else {
      const details = D || NO_DETAILS;
      r = fromDataset(p, country);
      // A visa the traveler already holds can change the dataset's answer.
      const exception = r && NEEDS_SOMETHING.has(r.status) && details.exceptions
        ? details.exceptions(p, held, profile.residence) : null;
      if (exception) r = { basis: 'written', ...exception, steps: [] };
      if (!r) {
        const traveler = { passport: p, held };
        r = { steps: [], ...territories.entry(traveler, dest.country, destName, (code) => fromDataset(p, code)) };
      }
      if (r.status === 'eta_required') {
        r.authName = r.authName || details.etaName || 'Electronic travel authorization';
      }
      r.steps = [...(details.links[r.status] || []), ...r.steps];
    }

    if (base.source && r.status !== 'domestic' && !r.steps.some((s) => s.url === base.source.url)) {
      const official = L('Read official entry guidance', base.source.url);
      // Dataset answers: put the official page first, ahead of the general lookup sites.
      if (r.basis === 'dataset') r.steps.unshift(official); else r.steps.push(official);
    }
    return finish(Object.assign({}, base, r));

    function finish(res) {
      res.destinationName = res.destination ? countryName(res.destination) : null;
      const h = headlineFor(res.status, res.destinationName || 'Destination', res);
      res.headline = h.charAt(0).toUpperCase() + h.slice(1);
      res.basis = res.basis || (['domestic', 'citizen', 'resident', 'resident_unlisted', 'has_visa'].includes(res.status) ? 'profile' : res.status === 'unknown' ? null : 'written');
      res.short = shortFor(res);
      res.need = needFor(res);
      res.tone = TONE[res.status] || 'muted';
      res.heldForDestination = res.destination ? holdsVisaFor(res.destination) : false;
      return res;
    }
  }

  // A compact fingerprint used to decide whether a saved trip's guidance changed.
  function snapshotOf(result) {
    return { status: result.status, version: result.version, headline: result.headline, short: result.short };
  }

  root.VPC = {
    SCHENGEN, COUNTRY_NAMES, PASSPORT_ADJ, passportOptions, passportLabel, AIRPORTS, DESTINATIONS,
    countryName, normalizeCode, airportInfo, placeCode, codeFromCity, evaluateTrip, snapshotOf
  };
})(typeof self !== 'undefined' ? self : globalThis);
