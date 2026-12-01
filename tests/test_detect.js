// Run from the repository root: node tests/test_detect.js .
// Tests detector.js against signals captured from real pages (Nov 22 2026) plus synthetic airline cases.
const fs = require('fs'), vm = require('vm'), dir = process.argv[2];
const ctx = { URL, URLSearchParams, atob }; ctx.self = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(dir + '/airports-data.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync(dir + '/territories.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync(dir + '/rules.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync(dir + '/itinerary.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync(dir + '/detector.js', 'utf8'), ctx);
const { VPC, VPCDetect } = ctx;
const F = (role, label, value = '', text = '') => ({ role, label, value, text });

const cases = [
  ['REAL Google Flights PIT→LHR', {
    href: 'https://www.google.com/travel/flights?q=Flights%20to%20LHR%20from%20PIT%20on%202026-12-20&hl=en&curr=USD',
    title: 'Pittsburgh to London | Google Flights',
    fields: [
      F('to', 'Number of children aged 2 to 11 | i10-2'), F('to', 'Remove child aged 2 to 11'), F('to', 'Add child aged 2 to 11'),
      F('from', 'Where from? Pittsburgh PIT', 'Pittsburgh'), F('from', 'Enter your origin'), F('from', 'Origin, Select multiple airports'),
      F('to', 'Where to? London LHR', 'London'), F('to', 'Enter your destination'), F('to', 'Destination, Select multiple airports'),
      F('from', 'From 1245 US dollars round trip total. 1 stop flight with JetBlue. Leaves Pittsburgh International Airport at 12:13 PM on Sunday, December 20 and arrives at Heathrow Airport at 6:55 AM')
    ], ld: [], text: 'Flight search\nRound trip\nPittsburgh PIT\nLondon LHR\n12:13 PM\nPIT\n6:55 AM+1\nLHR'
  }, 'PIT', 'LHR', 'the search boxes'],

  ['Google Flights: user typing a new destination (label not updated yet)', {
    href: 'https://www.google.com/travel/flights/search?tfs=CBwQAhoe', title: 'Google Flights',
    fields: [F('from', 'Where from? Pittsburgh PIT', 'Pittsburgh'), F('to', 'Where to? London LHR', 'Par')], ld: [], text: ''
  }, 'PIT', 'LHR'],

  ['Google Flights: after picking Paris (city, all airports)', {
    href: 'https://www.google.com/travel/flights/search?tfs=CBwQAhoe', title: 'Pittsburgh to Paris | Google Flights',
    fields: [F('from', 'Where from? Pittsburgh PIT', 'Pittsburgh'), F('to', 'Where to? Paris', 'Paris')], ld: [], text: ''
  }, 'PIT', 'PAR'],

  ['REAL Expedia PIT→MEX (destination box still loading)', {
    href: 'https://www.expedia.com/Flights-Search?leg1=from%3APittsburgh%2C%20PA%20(PIT-Pittsburgh%20Intl.)%2Cto%3AMexico%20City%2C%20Mexico%20(MEX-Benito%20Juarez%20Intl.)%2Cdeparture%3A12%2F20%2F2026TANYT&mode=search',
    title: 'PIT to MEX flights',
    fields: [F('to', 'Things to do'), F('from', 'input-id__r27_ | Placeholder | Leaving from', 'Pittsburgh, PA (PIT-Pittsburgh Intl.)'),
      F('from', 'EGDSSearchFormLocationField-AirportCode-origin_select', 'PIT')], ld: [], text: ''
  }, 'PIT', 'MEX', 'the search link'],

  ['Expedia search form only (no leg1 link yet)', {
    href: 'https://www.expedia.com/Flights', title: 'Expedia',
    fields: [F('from', 'EGDSSearchFormLocationField-AirportCode-origin_select', 'PIT'),
      F('to', 'EGDSSearchFormLocationField-AirportCode-destination_select', 'HND')], ld: [], text: ''
  }, 'PIT', 'HND', 'the search boxes'],

  ['REAL Kayak PIT→HND', {
    href: 'https://www.kayak.com/flights/PIT-HND/2026-12-20?sort=bestflight_a', title: 'PIT to HND, 12/20',
    fields: [], ld: [], text: 'Edit search form\nPIT - HND\nDec 20'
  }, 'PIT', 'HND'],

  ['United (link ?f=&t=)', {
    href: 'https://www.united.com/en/us/fsr/choose-flights?f=PIT&t=HND&d=2026-12-20&tt=1&px=1', title: 'Choose flights | United Airlines',
    fields: [], ld: [], text: ''
  }, 'PIT', 'HND', 'the search link'],

  ['American (JSON slices in link)', {
    href: 'https://www.aa.com/booking/search?locale=en_US&pax=1&type=OneWay&slices=%5B%7B%22orig%22%3A%22PIT%22%2C%22origNearby%22%3Afalse%2C%22dest%22%3A%22LHR%22%7D%5D',
    title: 'American Airlines', fields: [], ld: [], text: ''
  }, 'PIT', 'LHR', 'the search link'],

  ['Airline form with "Departure airport"/"Arrival airport" labels', {
    href: 'https://www.example-airline.com/book', title: 'Book a flight',
    fields: [F('from', 'Departure airport | depAirport', 'Toronto (YYZ)'), F('to', 'Arrival airport | arrAirport', 'Mexico City (MEX)')], ld: [], text: ''
  }, 'YYZ', 'MEX'],

  ['Unknown airport code still detected from a labeled box', {
    href: 'https://www.example-airline.com/book', title: 'Book',
    fields: [F('from', 'From', 'Pittsburgh (PIT)'), F('to', 'To', 'Tbilisi (TBS)')], ld: [], text: ''
  }, 'PIT', 'TBS'],

  ['Confirmation page with schema.org FlightReservation', {
    href: 'https://www.example-airline.com/trip/ABC123', title: 'Your trip',
    fields: [], text: '',
    ld: [JSON.stringify({ '@context': 'http://schema.org', '@type': 'FlightReservation', reservationFor: { '@type': 'Flight',
      departureAirport: { '@type': 'Airport', iataCode: 'PIT' }, arrivalAirport: { '@type': 'Airport', iataCode: 'YYZ' } } })]
  }, 'PIT', 'YYZ', 'the booking details'],

  ['Skyscanner title only (link blocked)', {
    href: 'https://www.skyscanner.com/', title: 'Cheap flights from Pittsburgh to Tokyo on Skyscanner', fields: [], ld: [], text: ''
  }, 'PIT', 'TYO', 'the page title'],

  ['REAL Google Flights Portland→Albuquerque (cities picked, labels have no codes)', {
    href: 'https://www.google.com/travel/flights?q=Flights%20to%20Albuquerque%20from%20Portland%20on%202026-12-09%20through%202026-12-25&hl=en&curr=USD',
    title: 'Portland to Albuquerque | Google Flights',
    fields: [F('from', 'Where from?', 'Portland'), F('to', 'Where to?', 'Albuquerque')], ld: [],
    text: 'Flight search\nRound trip\n1\nEconomy (include Basic)\nPortland\nAlbuquerque\nTop departing flights\nSorted by top flights\n5:00 AM\nPDX\n12:31 PM\nABQ\n0\n0\n$388\nround trip\n1 stop6 hr 31 minUnited\n6:20 AM\nPDX\n1:15 PM\nABQ\n1\n0\n$388'
  }, 'PDX', 'ABQ', 'the search boxes'],

  ['Google: boxes hold cities we cannot match, results rows still give the route', {
    href: 'https://www.google.com/travel/flights/search?tfs=x', title: 'Google Flights',
    fields: [F('from', 'Where from?', 'Someplace'), F('to', 'Where to?', 'Elsewhere')], ld: [],
    text: 'Top departing flights\n5:00 AM\nPDX\n12:31 PM\nABQ\n$388\n6:20 AM\nPDX\n1:15 PM\nABQ\n$388\n7:00 AM\nSEA\n9:00 AM\nSFO'
  }, 'PDX', 'ABQ', 'the flight results'],

  ['Google wide layout: "AUS–ABQ" summary in each result row', {
    href: 'https://www.google.com/travel/flights/search?tfs=x', title: 'Google Flights', fields: [], ld: [],
    text: '6:10 AM – 8:40 AM\nSouthwest\n3 hr 30 min\nAUS–ABQ\n1 stop\n40 min DAL\n10:30 AM – 11:30 AM\n2 hr\nAUS–ABQ\nNonstop'
  }, 'AUS', 'ABQ', 'the flight results'],

  ['Half-typed destination ("alb") does not become Albany', {
    href: 'https://www.google.com/travel/flights/search?tfs=x', title: 'Google Flights',
    fields: [F('from', 'Where from?', 'Portland'), F('to', 'Where to?', 'alb')], ld: [], text: ''
  }, null, null],

  ['Small city by name in a labeled box (Tbilisi)', {
    href: 'https://www.example-airline.com/book', title: 'Book',
    fields: [F('from', 'From', 'Minsk'), F('to', 'To', 'Tbilisi')], ld: [], text: ''
  }, 'MSQ', 'TBS'],

  ['NEGATIVE: Kayak security check page', {
    href: 'https://www.kayak.com/security/check?out=%2Fflights%2FPIT-YYZ%2F2026-12-20', title: '',
    fields: [F('to', 'Go to the kayak homepage'), F('to', 'Go to Explore')], ld: [], text: 'Security Check:\nPlease confirm that you are a real KAYAK user.'
  }, null, null],

  ['NEGATIVE: news page with currency pairs and month names', {
    href: 'https://news.example.com/markets', title: 'Markets today',
    fields: [F('to', 'Skip to content')], ld: [], text: 'USD - EUR rose. DEC - JAN outlook. Nice to see. THE to AND'
  }, null, null],

  ['NEGATIVE: same airport both ends', {
    href: 'https://x.example.com/?from=PIT&to=PIT', title: '', fields: [], ld: [], text: ''
  }, null, null],
];

let fail = 0;
for (const [name, sig, from, to, method] of cases) {
  const r = VPCDetect.detectFromSignals(sig, VPC);
  const ok = from === null ? r === null : !!r && r.from === from && r.to === to && (!method || r.method === method);
  if (!ok) fail++;
  console.log(ok ? 'PASS' : 'FAIL', name, '->', r ? `${r.from}→${r.to} (${r.method})` : 'null');
}

// classifyLabel spot checks
const cl = VPCDetect.classifyLabel;
const labels = [['Where from? Pittsburgh PIT', 'from'], ['Where to? Tokyo HND', 'to'], ['Departure', null], ['Return', null],
  ['Swap origin and destination', null], ['EGDSSearchFormLocationField-AirportCode-destination_select', 'to'], ['Going to', 'to']];
for (const [l, exp] of labels) { const got = cl(l); if (got !== exp) fail++; console.log(got === exp ? 'PASS' : 'FAIL', 'label', JSON.stringify(l), '->', got); }

console.log(fail ? `${fail} FAILED` : 'ALL PASSED');
process.exit(fail ? 1 : 0);