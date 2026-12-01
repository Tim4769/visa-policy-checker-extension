// Run from the repository root: node tests/test_travelers.js .
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const directory = process.argv[2];
const context = vm.createContext({});
context.self = context;
for (const file of ['airports-data.js', 'visa-data.js', 'territories.js', 'rules.js',
  'travelers.js', 'transit.js', 'advice.js']) {
  vm.runInContext(fs.readFileSync(`${directory}/${file}`, 'utf8'), context);
}
const { VPCTravelers, VPCTransit, VPCAdvice } = context;
const document = VPCTravelers.newDocument;

let checks = 0;
function check(name, actual, expected) {
  // Values come from another context, so compare them as plain data.
  assert.deepStrictEqual(JSON.parse(JSON.stringify(actual)), expected, name);
  checks++;
}

function traveler(passport, documents = [], passportExpires = '') {
  return {
    ...VPCTravelers.newTraveler('Test'), passport, residence: 'OTHER',
    passportExpires, documents
  };
}

function answer(person, from, to, date, middle) {
  const slices = middle
    ? [[{ from, to: middle, date }, { from: middle, to, date }]] : undefined;
  const checked = VPCTransit.checkTrip(person, { from, to, date, slices });
  return middle ? checked.directions[0].stops[0].tone : checked.main.status;
}

function testDocumentNames() {
  const held = (...args) =>
    VPCTravelers.on(traveler('BY', [document(...args)]), '2027-01-01')
      .heldVisas;
  check('visa', held('visa', 'JP'), ['JP']);
  check('French visa covers Schengen', held('visa', 'FR'), ['SCHENGEN']);
  check('green card', held('permanent', 'US'), ['US_PR']);
  check('residence permit', held('residence', 'DE'), ['SCHENGEN_RES']);
  const label = (...args) => VPCTravelers.documentLabel(document(...args));
  check('green card label', label('permanent', 'US'), 'U.S. green card');
  check('visa label', label('visa', 'SCHENGEN'), 'Schengen visa');
}

function testExpiration() {
  const person = traveler('BY', [document('visa', 'JP', '2027-01-20')]);
  check('day before', answer(person, 'JFK', 'HND', '2027-01-19'), 'has_visa');
  check('last day', answer(person, 'JFK', 'HND', '2027-01-20'), 'has_visa');
  check('day after', answer(person, 'JFK', 'HND', '2027-01-21'),
    'visa_required');
  check('no expiry', answer(traveler('BY', [document('visa', 'JP')]), 'JFK',
    'HND', '2040-01-01'), 'has_visa');
  person.documents[0].isOn = false;
  check('turned off', answer(person, 'JFK', 'HND', '2027-01-01'),
    'visa_required');
  check('off document gives no warning',
    VPCTravelers.warnings(person, '2030-01-01'), []);
}

function testWarnings() {
  const warn = (expires, date) =>
    VPCTravelers.warnings(traveler('BY', [], expires), date)
      .map((warning) => warning.tone);
  check('passport fine', warn('2028-01-01', '2027-01-01'), []);
  check('exactly six months', warn('2027-07-15', '2027-01-15'), []);
  check('one day short', warn('2027-07-14', '2027-01-15'), ['warn']);
  check('month end', warn('2027-02-28', '2026-08-31'), []);
  check('expired', warn('2026-12-31', '2027-01-01'), ['danger']);
  check('no date given', warn('', '2027-01-01'), []);
}

function testReturnDate() {
  // The U.S. visa is valid going out, but not on the way back through London.
  const person = traveler('BY', [document('visa', 'US', '2027-01-25')]);
  const leg = (from, to, date) => ({ from, to, date });
  const checked = VPCTransit.checkTrip(person, {
    from: 'MSQ', to: 'NBO', slices: [
      [leg('MSQ', 'LHR', '2027-01-20'), leg('LHR', 'NBO', '2027-01-20')],
      [leg('NBO', 'LHR', '2027-02-03'), leg('LHR', 'MSQ', '2027-02-03')]
    ]
  });
  check('each direction uses its own date',
    checked.directions.map((direction) => direction.stops[0].tone),
    ['warn', 'danger']);
}

function testExemptions() {
  const tone = (item) =>
    answer(traveler('BY', item ? [item] : []), 'MSQ', 'NBO', '2027-01-01',
      'LHR');
  check('UK, no documents', tone(null), 'danger');
  check('UK, Canada permanent residence', tone(document('permanent', 'CA')),
    'warn');
  check('UK, German residence permit', tone(document('residence', 'DE')),
    'warn');
  check('UK, Schengen visa is not enough', tone(document('visa', 'FR')),
    'danger');
  check('UK, Japan visa is not enough', tone(document('visa', 'JP')),
    'danger');
}

function advise(person, from, to, date, middle) {
  const path = [from, middle, to].filter(Boolean);
  const legs = path.slice(1)
    .map((code, i) => ({ from: path[i], to: code, date }));
  return VPCAdvice.advise(person, { from, to, date, slices: [legs] });
}

function testVerdict() {
  const text = (person, to) =>
    VPCAdvice.verdict(advise(person, 'MSQ', to, '2027-01-01')).text;
  check('needs a visa', text(traveler('BY'), 'HND'), '1 to sort out');
  check('holds a visa', text(traveler('BY', [document('visa', 'JP')]), 'HND'),
    'Nothing flagged');
  check('visa and passport', text(traveler('BY', [], '2000-01-01'), 'HND'),
    '2 to sort out');
  check('unknown airport', text(traveler('BY'), 'QQQ'), '1 unknown');
  const twoInSchengen = VPCAdvice.advise(traveler('BY'), {
    from: 'MSQ', to: 'BCN', slices: [[{ from: 'MSQ', to: 'CDG' },
      { from: 'CDG', to: 'AMS' }, { from: 'AMS', to: 'BCN' }]]
  });
  check('one Schengen visa counts once', twoInSchengen.items.map((item) =>
    [item.todo, item.codes]), [['Get a Schengen visa', ['CDG', 'AMS', 'BCN']]]);
}

function testReasons() {
  const DATE = '2027-01-15';
  const main = (documents, to, passport = 'BY') => {
    const { directions } =
      advise(traveler(passport, documents), 'MSQ', to, DATE);
    return directions[0].stops[0].reason;
  };
  const layover = (documents, middle) =>
    advise(traveler('BY', documents), 'MSQ', 'NBO', DATE, middle)
      .directions[0].stops[0].reason;
  check('has the visa', main([document('visa', 'JP')], 'HND'),
    'Your Japan visa should cover this.');
  check('visa from one Schengen country',
    main([document('visa', 'FR')], 'FRA'),
    'Your France visa should cover this.');
  check('no documents', main([], 'HND'), 'Your Belarusian passport needs one.');
  check('expired',
    main([document('visa', 'JP', '2027-01-10')], 'HND'),
    'Your Japan visa would work, but it expires Jan 10, 2027.');
  check('has another visa', main([document('visa', 'US')], 'HND'),
    'You have a U.S. visa, but not a Japan visa.');
  check('e-visa is not suggested twice', main([], 'DEL'),
    'Your Belarusian passport needs one.');
  check('passport is enough', main([], 'TBS'),
    'Your Belarusian passport is enough for a short visit.');
  check('passport without an adjective', main([], 'HND', 'FR'),
    'Your passport from France is enough for a short visit.');
  check('UK layover, exempt', layover([document('visa', 'US')], 'LHR'),
    'Your U.S. visa may exempt you.');
  check('UK layover, Japan visa ruled out',
    layover([document('visa', 'JP')], 'LHR'),
    'Your Japan visa doesn\'t change this. A UK visa should also work.');
  check('Canada layover', layover([document('visa', 'US')], 'YYZ'),
    'You have a U.S. visa, but not a Canada transit visa. A Canada visa or ' +
    'a U.S. green card should also work.');
  check('UK layover, only the helpful document is named',
    layover([document('visa', 'JP'), document('visa', 'US')], 'LHR'),
    'Your U.S. visa may exempt you.');
  check('UK layover, either document works',
    layover([document('visa', 'US'), document('visa', 'CA')], 'LHR'),
    'Your U.S. visa or Canada visa may exempt you.');
  check('Mexico accepts a U.S. visa', main([document('visa', 'US')], 'MEX'),
    'Your U.S. visa may exempt you.');
  check('Mexico, what would help', /U\.S\. visa.*might exempt you/
    .test(main([], 'MEX')), true);
  const off = document('visa', 'JP');
  off.isOn = false;
  check('turned off is not mentioned', main([off], 'HND'),
    'Your Belarusian passport needs one.');
}

function testJapan() {
  const reason = (person) =>
    advise(person, 'JFK', 'HND', '2027-01-15').directions[0].stops[0].reason;
  const inUS = (documents) =>
    ({ ...traveler('BY', documents), residence: 'US' });
  check('lives in the U.S.', reason(inUS([document('visa', 'US')])),
    'You live in the U.S., so you can apply online.');
  check('expired visa comes first',
    reason(inUS([document('visa', 'JP', '2027-01-10')])),
    'Your Japan visa would work, but it expires Jan 10, 2027.');
  check('lives elsewhere', reason(traveler('BY')),
    'Your Belarusian passport needs one.');
}

function testHome() {
  const home = (documents) => {
    const person = { ...traveler('BY', documents), residence: 'US' };
    const stop = advise(person, 'HND', 'PIT', '2027-01-15')
      .directions[0].stops[0];
    return [stop.status, stop.reason];
  };
  check('home with a visa', home([document('visa', 'US')]),
    ['resident', 'Your U.S. visa should cover this.']);
  check('home without one', home([])[0], 'resident_unlisted');
  check('home, what to add', /^Add your U\.S\. visa/.test(home([])[1]), true);
  check('expired visa at home',
    home([document('visa', 'US', '2027-01-01')])[0], 'resident_unlisted');
}

function testOlderVersions() {
  const moved = VPCTravelers.fromOldProfile({
    passport: 'BY', residence: 'US', heldVisas: ['US', 'US_PR', 'SCHENGEN'],
    example: 'natasha'
  });
  check('name', moved.name, 'Natasha Belova');
  check('documents', VPCTravelers.on(moved).heldVisas,
    ['US', 'US_PR', 'SCHENGEN']);
  const old = { passport: 'BY', residence: 'US', heldVisas: ['JP'] };
  check('old saved trip still works',
    answer(old, 'JFK', 'HND', '2027-01-01'), 'has_visa');
  const original = VPCTravelers.natasha();
  const copy = VPCTravelers.copyOf(original);
  copy.documents[0].isOn = false;
  check('a copy is separate', original.documents[0].isOn, true);
}

testDocumentNames();
testExpiration();
testWarnings();
testReturnDate();
testExemptions();
testVerdict();
testReasons();
testJapan();
testHome();
testOlderVersions();
console.log(`ALL PASSED (${checks} checks)`);
