# Usage: python3 tools/build_airports.py <folder with OurAirports airports.csv + countries.csv> airports-data.js
# Data: https://github.com/davidmegginson/ourairports-data (OurAirports, public domain)
# Build a compact airports-data.js from OurAirports CSVs (public domain).
import csv, json, re, sys, collections
raw, out = sys.argv[1], sys.argv[2]
countries = {}
with open(f'{raw}/countries.csv', newline='', encoding='utf-8') as f:
    for r in csv.DictReader(f):
        if re.fullmatch(r'[A-Z]{2}', r['code']): countries[r['code']] = r['name']
TIER = {'large_airport': 'L', 'medium_airport': 'M', 'small_airport': 'S'}
best = {}
stats = collections.Counter()
with open(f'{raw}/airports.csv', newline='', encoding='utf-8') as f:
    for r in csv.DictReader(f):
        code = (r['iata_code'] or '').strip()
        if not re.fullmatch(r'[A-Z]{3}', code): continue
        t = TIER.get(r['type'])
        if not t: stats['skip-type'] += 1; continue           # closed, heliport, seaplane base
        if r['scheduled_service'] != 'yes' and t != 'L': stats['skip-unscheduled'] += 1; continue
        cc = r['iso_country']
        if not re.fullmatch(r'[A-Z]{2}', cc): continue
        city = (r['municipality'] or r['name']).replace('|', ' ').strip()
        rank = 'LMS'.index(t)
        if code not in best or rank < best[code][3]:
            best[code] = (code, city, cc, rank)
        stats[t] += 1
rows = sorted(best.values(), key=lambda x: (x[3], x[0]))
lines = '\n'.join(f'{c}|{city}|{cc}|{"LMS"[rk]}' for c, city, cc, rk in rows)
js = ('/* Airport list generated from OurAirports (https://ourairports.com/data/, public domain),\n'
      ' * downloaded 2026-11-22. Airports with an IATA code and scheduled service (plus all large airports).\n'
      ' * Format per line: CODE|city|country|size (L large, M medium, S small). Regenerate rather than edit by hand.\n */\n'
      '(function (root) {\n  root.VPC_AIRPORT_DATA = ' + json.dumps(lines, ensure_ascii=False) + ';\n'
      '  root.VPC_COUNTRY_DATA = ' + json.dumps(countries, ensure_ascii=False, sort_keys=True) + ';\n'
      "})(typeof self !== 'undefined' ? self : globalThis);\n")
open(out, 'w', encoding='utf-8').write(js)
print(len(rows), 'airports;', len(countries), 'countries;', len(js.encode()) // 1024, 'KB;', dict(stats))
for c in ['PDX', 'ABQ', 'PWM', 'HND', 'NRT', 'PIT', 'LHR', 'MSQ', 'TBS', 'CDG', 'YYZ']:
    print(c, best.get(c))
