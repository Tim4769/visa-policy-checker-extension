// Run from the repository root: node tests/test_everywhere.js .
// Every airport and every country must give every passport a usable answer.
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const directory = process.argv[2];
const context = vm.createContext({});
context.self = context;
for (const file of ['airports-data.js', 'visa-data.js', 'territories.js',
  'rules.js', 'travelers.js', 'transit.js', 'advice.js']) {
  vm.runInContext(fs.readFileSync(`${directory}/${file}`, 'utf8'), context);
}
const { VPC, VPCTravelers, VPCTransit, VPCAdvice } = context;
const document = VPCTravelers.newDocument;

let checks = 0;
function check(name, actual, expected) {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(actual)), expected, name);
  checks++;
}

function traveler(passport, documents = [], residence = 'OTHER') {
  return {
    ...VPCTravelers.newTraveler('Test'), passport, residence, documents
  };
}

function main(person, to, from = 'ADD') {
  return VPCTransit.checkTrip(person, { from, to }).main;
}

function testEveryAirport() {
  const airports = context.VPC_AIRPORT_DATA.split('\n')
    .map((line) => line.split('|')[0]);
  // One airport per country is enough for every passport.
  const perCountry = new Map();
  for (const code of airports) {
    perCountry.set(VPC.airportInfo(code).country, code);
  }
  const bad = [];
  let answers = 0;
  for (const [passport] of VPC.passportOptions()) {
    for (const code of perCountry.values()) {
      const result = main(traveler(passport), code);
      const isUsable = result.status !== 'unknown' && result.short &&
        result.headline && result.detail && result.tone &&
        !/undefined|null/.test(result.headline + result.short + result.detail);
      if (!isUsable) bad.push(`${passport} ${code} ${result.headline}`);
      answers++;
    }
  }
  check('every country and passport', bad, []);
  const person = traveler('BY');
  check('every airport', airports.filter((code) =>
    main(person, code).status === 'unknown'), []);
  console.log(`${answers} passport and country pairs, ` +
    `${airports.length} airports`);
}

function testEveryLayover() {
  const bad = [];
  const person = traveler('BY', [document('visa', 'US')], 'US');
  for (const line of context.VPC_AIRPORT_DATA.split('\n')) {
    const code = line.split('|')[0];
    const advised = VPCAdvice.advise(person, {
      from: 'ADD', to: 'HND',
      slices: [[{ from: 'ADD', to: code }, { from: code, to: 'HND' }]]
    });
    const [stop] = advised.directions[0].stops;
    if (!stop.short || stop.tone === 'muted') bad.push(code);
  }
  check('every layover', bad, []);
}

function testTypedPlaces() {
  const countryOf = (text) => {
    const place = VPC.airportInfo(VPC.placeCode(text));
    return place ? place.country : null;
  };
  const expected = {
    Qatar: 'QA', doha: 'QA', DOH: 'QA', doh: 'QA', France: 'FR', USA: 'US',
    UK: 'GB', 'south korea': 'KR', Türkiye: 'TR', turkey: 'TR', Georgia: 'GE',
    Monaco: 'MC', 'Vatican City': 'VA', Andorra: 'AD', Greenland: 'GL',
    'Puerto Rico': 'PR', 'Bali': 'ID', 'São Paulo': 'BR', 'sao paulo': 'BR',
    'Hong Kong': 'HK', 'The Bahamas': 'BS', 'Ivory Coast': 'CI',
    'Côte d’Ivoire': 'CI', Moscow: 'RU', RIO: 'BR', 'Portland, OR': 'US'
  };
  for (const [text, country] of Object.entries(expected)) {
    check(`typed ${text}`, countryOf(text), country);
  }
  check('nonsense', VPC.placeCode('qqqq zzzz'), null);
  check('empty', VPC.placeCode('  '), '');
  const missing = Object.entries(context.VPC_COUNTRY_DATA)
    .filter(([code, name]) => code !== 'ZZ' && countryOf(name) !== code)
    .map(([code, name]) => `${code} ${name} gave ${countryOf(name)}`);
  check('every country by name', missing, []);
  check('country without an airport', main(traveler('BY'),
    VPC.placeCode('Monaco')).destinationName, 'Monaco');
}

function testTerritories() {
  const status = (person, to, from) => main(person, to, from).status;
  const schengen = [document('visa', 'SCHENGEN')];
  check('Greenland, Schengen visa is not enough',
    status(traveler('BY', schengen), 'GOH'), 'visa_required');
  check('Greenland, residence permit',
    status(traveler('BY', [document('residence', 'DE')]), 'GOH'), 'visa_free');
  check('Greenland, visa-free for Denmark',
    status(traveler('US'), 'GOH'), 'visa_free');
  check('Greenland, Danish', status(traveler('DK'), 'GOH'), 'visa_free');
  check('Martinique, Schengen visa is not enough',
    status(traveler('BY', schengen), 'FDF'), 'visa_required');
  check('Martinique, visa-free for France',
    status(traveler('US'), 'FDF'), 'likely_free');
  check('Martinique, French', status(traveler('FR'), 'FDF'), 'visa_free');
  check('Aruba, listed', status(traveler('US'), 'AUA'), 'visa_free');
  check('Aruba, not listed', status(traveler('BY'), 'AUA'), 'visa_required');
  check('Aruba, Schengen visa', status(traveler('BY', schengen), 'AUA'),
    'visa_free_conditional');
  check('Aruba, U.S. visa, not on that list',
    status(traveler('BY', [document('visa', 'US')]), 'AUA'), 'visa_required');
  check('Aruba, U.S. visa, Indian',
    status(traveler('IN', [document('visa', 'US')]), 'AUA'),
    'visa_free_conditional');
  check('Curacao, Jamaican', status(traveler('JM'), 'CUR'), 'visa_free');
  check('Aruba, Jamaican', status(traveler('JM'), 'AUA'), 'visa_required');
  check('St Maarten, Guyanese', status(traveler('GY'), 'SXM'),
    'visa_required');
  check('Guam uses the U.S. answer', status(traveler('GB'), 'GUM'),
    'eta_required');
  check('Guam, U.S. visa',
    status(traveler('BY', [document('visa', 'US')]), 'GUM'), 'has_visa');
  check('Puerto Rico from the U.S.',
    status(traveler('BY', [], 'US'), 'BQN', 'JFK'), 'domestic');
  check('Jersey, UK visa',
    status(traveler('BY', [document('visa', 'GB')]), 'JER'), 'has_visa');
  check('Jersey from London', status(traveler('BY'), 'JER', 'LHR'),
    'domestic');
  check('American Samoa', main(traveler('BY'), 'PPG').short,
    'American Samoa visitor permit needed');
  check('Bermuda', status(traveler('BY'), 'BDA'), 'check_entry');
}

testEveryAirport();
testEveryLayover();
testTypedPlaces();
testTerritories();
console.log(`ALL PASSED (${checks} checks)`);
