// Run from the repository root: node tests/test_itinerary.js .
// The links and flight cards were captured from real pages on 30 Nov 2026.
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const directory = process.argv[2];
const context = vm.createContext({ URL, URLSearchParams, atob });
context.self = context;
for (const file of ['airports-data.js', 'visa-data.js', 'territories.js', 'rules.js',
  'travelers.js', 'transit.js', 'itinerary.js', 'detector.js']) {
  vm.runInContext(fs.readFileSync(`${directory}/${file}`, 'utf8'), context);
}
const { VPC, VPCItinerary, VPCTransit, VPCDetect, VPCTravelers } = context;
const isAirport = (code) => VPCDetect.isAirportCode(code, VPC);

const GOOGLE = 'https://www.google.com/travel/flights/';
const ONE_WAY = GOOGLE + 'booking?tfs=CBwQAhpgEgoyMDI3LTAxLTIwIh8KA1lZWhIKMjAyNy0wMS0yMBoDQ0RHKgJBRjIDMzU3Ih8KA0NERxIKMjAyNy0wMS0yMRoDREVMKgJBRjIDMjI2agcIARIDWVlacgcIARIDREVMQAFIAXABggELCP___________wGYAQI&hl=en';
const HALF_CHOSEN = GOOGLE + 'search?tfs=CBwQAhpgEgoyMDI3LTAxLTIwIh8KA1lZWhIKMjAyNy0wMS0yMBoDQ0RHKgJBRjIDMzU3Ih8KA0NERxIKMjAyNy0wMS0yMRoDREVMKgJBRjIDMjI2agcIARIDWVlacgcIARIDREVMGh4SCjIwMjctMDItMDNqBwgBEgNERUxyBwgBEgNZWVpAAUgBcAGCAQsI____________AZgBAQ';
const ROUND_TRIP = GOOGLE + 'booking?tfs=CBwQAhpgEgoyMDI3LTAxLTIwIh8KA1lZWhIKMjAyNy0wMS0yMBoDQ0RHKgJBRjIDMzU3Ih8KA0NERxIKMjAyNy0wMS0yMRoDREVMKgJBRjIDMjI2agcIARIDWVlacgcIARIDREVMGoIBEgoyMDI3LTAyLTAzIh8KA0RFTBIKMjAyNy0wMi0wMxoDQ0RHKgJBRjIDMjI1IiAKA0NERxIKMjAyNy0wMi0wMxoDQU1TKgJBRjIEMTM0MCIfCgNBTVMSCjIwMjctMDItMDMaA1lZWioCS0wyAzY5MWoHCAESA0RFTHIHCAESA1lZWkABSAFwAYIBCwj___________8BmAEB';

const GOOGLE_ROW = '2:51 PM\n – \n9:35 PM+1\nAmericanOperated by PSA ' +
  'Airlines as American Eagle\n20 hr 14 min\nPIT–DEL\n2 stops\nCLT, JFK\n' +
  '979 kg CO2e\n+7% emissions\n$527';
const GOOGLE_NONSTOP = '8:40 PM\n – \n9:50 PM+1\nAir Canada\n14 hr 40 min\n' +
  'YYZ–DEL\nNonstop\n945 kg CO2e\n$972';
const GOOGLE_OPENED = 'Departure\nWed, Jan 20\n$851\n4:30 PMToronto Pearson ' +
  'International Airport (YYZ)\nTravel time: 1 hr 25 min\n5:55 PMMontréal-' +
  'Pierre Elliott Trudeau International Airport (YUL)\nAir Canada\n4 hr 10 ' +
  'min layoverMontreal (YUL)\n10:05 PMMontréal-Pierre Elliott Trudeau ' +
  'International Airport (YUL)\nTravel time: 14 hr 10 minOvernight\n' +
  '10:45 PM+1Indira Gandhi International Airport (DEL)\nSelect flight';
const KAYAK_ROW = '5:20 pm – 2:10 am+2\nPorter Airlines, Qatar Airways\n' +
  '2 stops\nBOS\n 1h 30m layover, Boston Logan Intl\n, DOH\n 3h 40m ' +
  'layover, Doha Hamad Intl\n22h 20m\nYYZ\n-\nDEL\nAd\n$893\nQatar Airways';
const KAYAK_RETURN = '9:00 am – 8:00 pm\nAir France\n1 stop\nCDG\n 2h 00m ' +
  'layover\n18h 00m\nDEL\n-\nYYZ';

const show = (slices) => slices.map((slice) => [slice[0].from,
  ...slice.map((leg) => leg.to)].join('-')).join(' / ');
const card = (text, from, to) =>
  VPCItinerary.slicesFromCard(text, { from, to }, isAirport);

let checks = 0;
function check(name, actual, expected) {
  assert.deepStrictEqual(actual, expected, name);
  checks++;
}

function testLinks() {
  const read = (link) => show(VPCItinerary.slicesFromLink(link));
  check('one way', read(ONE_WAY), 'YYZ-CDG-DEL');
  check('return not chosen', read(HALF_CHOSEN), 'YYZ-CDG-DEL');
  check('round trip', read(ROUND_TRIP), 'YYZ-CDG-DEL / DEL-CDG-AMS-YYZ');
  check('no flights', read(GOOGLE + '?q=x'), '');
  check('flight dates',
    VPCItinerary.slicesFromLink(ROUND_TRIP)[1].map((leg) => leg.date).join(),
    '2027-02-03,2027-02-03,2027-02-03');
  check('broken link', read(GOOGLE + '?tfs=%%%'), '');
}

function testCards() {
  check('Google row', show(card(GOOGLE_ROW, 'PIT', 'DEL').slices),
    'PIT-CLT-JFK-DEL');
  check('nonstop', show(card(GOOGLE_NONSTOP, 'YYZ', 'DEL').slices),
    'YYZ-DEL');
  check('opened flight', show(card(GOOGLE_OPENED, 'YYZ', 'DEL').slices),
    'YYZ-YUL-DEL');
  check('Kayak row', show(card(KAYAK_ROW, 'YYZ', 'DEL').slices),
    'YYZ-BOS-DOH-DEL');
  check('Kayak round trip',
    show(card(`${KAYAK_ROW}\n${KAYAK_RETURN}`, 'YYZ', 'DEL').slices),
    'YYZ-BOS-DOH-DEL / DEL-CDG-YYZ');
  check('unreadable stop is reported',
    card('1:00 PM YYZ–DEL 2 stops CDG', 'YYZ', 'DEL').incomplete, true);
}

function node(text, parent) {
  return { innerText: text, parentElement: parent || null };
}

function testClicks() {
  const route = { from: 'YYZ', to: 'DEL' };
  const clicked = (element) =>
    VPCItinerary.flightAround(element, route, isAirport);
  const list = node(`${KAYAK_ROW}\n${GOOGLE_NONSTOP}\n${GOOGLE_NONSTOP}`);
  const row = node(KAYAK_ROW, list);
  check('click inside a row', show(clicked(node('2 stops', row)).slices),
    'YYZ-BOS-DOH-DEL');
  const roundTrip = node(`${KAYAK_ROW}\n${KAYAK_RETURN}`, list);
  check('click adds the return',
    show(clicked(node('x', node(KAYAK_ROW, roundTrip))).slices),
    'YYZ-BOS-DOH-DEL / DEL-CDG-YYZ');
  const twoRows = node(`${GOOGLE_NONSTOP}\n${GOOGLE_NONSTOP}`);
  check('neighboring flight is not mixed in',
    show(clicked(node(KAYAK_ROW, twoRows)).slices), 'YYZ-BOS-DOH-DEL');
  check('filter click', clicked(node('Stops', node('Airlines'))), null);
}

function detect(link, fields, clicked) {
  const signals = { href: link, title: '', fields, ld: [], text: '' };
  return VPCDetect.detectFromSignals(signals, VPC, clicked);
}

function testDetection() {
  const boxes = (from, to) => [
    { role: 'from', label: 'Where from?', value: from, text: '' },
    { role: 'to', label: 'Where to?', value: to, text: '' }
  ];
  const booking = detect(ONE_WAY, []);
  check('booking page route', `${booking.from}-${booking.to}`, 'YYZ-DEL');
  // The return page's boxes say DEL to YYZ, but the trip is still YYZ to DEL.
  const half = detect(HALF_CHOSEN, boxes('DEL', 'YYZ'),
    card(KAYAK_RETURN, 'DEL', 'YYZ'));
  check('return clicked', show(half.slices), 'YYZ-CDG-DEL / DEL-CDG-YYZ');
  check('trip direction', `${half.from}-${half.to}`, 'YYZ-DEL');
  const search = detect(GOOGLE, boxes('TYO', 'LON'), {
    slices: [VPCItinerary.legsFromCodes(['HND', 'HEL', 'LHR'])],
    incomplete: false
  });
  check('click gives exact airports', `${search.from}-${search.to}`,
    'HND-LHR');
  check('nothing clicked', detect(GOOGLE, boxes('PIT', 'LHR')).slices.length,
    0);
  const stale = detect(GOOGLE, boxes('PIT', 'LHR'),
    card(KAYAK_ROW, 'YYZ', 'DEL'));
  check('another route is ignored', stale.slices.length, 0);
}

const person = (passport, residence, heldVisas = []) =>
  ({ passport, residence, heldVisas });
const NATASHA = VPCTravelers.natasha();

// Every stop except the main answer, which ends the first direction.
function stops(profile, ...paths) {
  const slices = paths.map((path) =>
    VPCItinerary.legsFromCodes(path.split('-')));
  const trip = { from: slices[0][0].from, to: paths[0].slice(-3), slices };
  const [going, ...others] = VPCTransit.checkTrip(profile, trip).directions;
  return [...going.stops.slice(0, -1),
    ...others.flatMap((direction) => direction.stops)];
}

function tones(profile, ...paths) {
  return stops(profile, ...paths).map((stop) => `${stop.code} ${stop.tone}`)
    .join(', ');
}

function testTransit() {
  const belarusian = person('BY', 'BY');
  check('UK list', tones(belarusian, 'MSQ-LHR-JFK'), 'LHR danger');
  check('UK list, U.S. visa', tones(NATASHA, 'PIT-LHR-IST'), 'LHR warn');
  check('UK not listed', tones(person('US', 'US'), 'PIT-LHR-NBO'), 'LHR ok');
  check('U.S. visa', tones(belarusian, 'MSQ-JFK-MEX'), 'JFK danger');
  check('U.S. ESTA', tones(person('GB', 'GB'), 'LHR-JFK-MEX'), 'JFK danger');
  check('Canada eTA', tones(person('GB', 'GB'), 'LHR-YYZ-MEX'), 'YYZ danger');
  check('Canada visa', tones(NATASHA, 'PIT-YYZ-HND'), 'YYZ danger');
  check('Canada, green card',
    tones(person('BY', 'US', ['US_PR']), 'PIT-YYZ-HND'), 'YYZ ok');
  check('Canada conditional', tones(person('CN', 'CN'), 'PVG-YYZ-MEX'),
    'YYZ warn');
  check('Schengen list', tones(person('NG', 'NG'), 'LOS-FRA-JFK'),
    'FRA danger');
  check('Schengen list, U.S. visa',
    tones(person('NG', 'NG', ['US']), 'LOS-FRA-JFK'), 'FRA warn');
  check('Schengen list, UK visa does not help',
    tones(person('NG', 'NG', ['GB']), 'LOS-FRA-JFK'), 'FRA danger');
  check('Schengen visa held',
    tones(person('NG', 'NG', ['SCHENGEN']), 'LOS-FRA-JFK'), 'FRA info');
  check('Schengen visa-free', tones(person('US', 'US'), 'PIT-FRA-NBO'),
    'FRA ok');
  check('no rule: visa-free', tones(NATASHA, 'PIT-IST-TBS'), 'IST ok');
  check('no rule: visa needed', tones(NATASHA, 'PIT-NRT-BKK'), 'NRT warn');
  check('no rule: visa on arrival', tones(NATASHA, 'PIT-DOH-HKG'),
    'DOH info');
  const shortAt = (path) => stops(NATASHA, path)[0].short;
  check('Qatar uses the dataset', shortAt('PIT-DOH-HKG'),
    'Visa on arrival if you leave the airport');
  check('Japan layover', shortAt('PIT-NRT-BKK'),
    'E-visa needed to leave the airport');
}

function testWhereStopsAre() {
  check('before leaving home', tones(NATASHA, 'PIT-CLT-JFK-DEL'),
    'CLT ok, JFK ok');
  check('two Schengen airports mean entering',
    tones(NATASHA, 'DEL-CDG-AMS-PIT'), 'CDG danger, AMS danger');
  check('one Schengen airport stays airside',
    tones(NATASHA, 'DEL-CDG-PIT'), 'CDG warn');
  check('first airport of the destination',
    tones(NATASHA, 'PIT-FRA-CDG'), 'FRA danger');
  check('domestic last flight', tones(person('GB', 'GB'), 'LHR-JFK-DTW-PIT'),
    'JFK danger, DTW ok');
  check('return flights', tones(NATASHA, 'PIT-HND', 'HND-YYZ-PIT'),
    'YYZ danger, PIT info');
  const changed = VPCTransit.checkTrip(NATASHA, {
    from: 'PIT', to: 'IST',
    slices: [[{ from: 'PIT', to: 'LHR' }, { from: 'LGW', to: 'IST' }]]
  });
  check('airport change', changed.directions[0].stops[0].tone, 'danger');
  check('unknown airport', tones(NATASHA, 'PIT-QQQ-HND'), 'QQQ muted');
  check('nonstop', tones(NATASHA, 'PIT-HND'), '');
}

testLinks();
testCards();
testClicks();
testDetection();
testTransit();
testWhereStopsAre();
console.log(`ALL PASSED (${checks} checks)`);
