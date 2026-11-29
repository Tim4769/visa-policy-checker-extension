# Usage: python3 tools/build_visa.py <passport-index-tidy-iso2.csv> visa-data.js
# Data: https://github.com/imorte/passport-index-data (MIT). Update the "last updated" date in the script to match the dataset.
# Build visa-data.js from imorte/passport-index-data (MIT; source passportindex.org).
import csv, json, re, sys
src, out = sys.argv[1], sys.argv[2]
CODE = {'visa free': 'F', 'visa on arrival': 'A', 'e-visa': 'E', 'eta': 'T', 'visa required': 'R', 'no admission': 'N', '-1': '-'}
table, dests, unknown = {}, set(), set()
for r in csv.DictReader(open(src, encoding='utf-8')):
    p, d, v = r['Passport'], r['Destination'], r['Requirement'].strip()
    if not (re.fullmatch(r'[A-Z]{2}', p) and re.fullmatch(r'[A-Z]{2}', d)): continue
    tok = v if v.isdigit() else CODE.get(v)
    if tok is None: unknown.add(v); continue
    table.setdefault(p, {})[d] = tok; dests.add(d)
order = sorted(dests)
rows = {p: ','.join(table[p].get(d, '') for d in order) for p in sorted(table)}
js = ('/* Visa requirements for short visits, 199 passports x 199 destinations.\n'
      ' * Generated from imorte/passport-index-data (MIT License, Copyright (c) 2019; data from passportindex.org),\n'
      ' * dataset last updated 17 February 2026, downloaded 2026-11-22. Third-party data, NOT an official source.\n'
      ' * Each passport row lists destinations in VPC_VISA_DESTS order. Tokens: number = visa-free days,\n'
      ' * F visa free, A visa on arrival, E e-visa, T electronic travel authorization, R visa required,\n'
      ' * N no admission, - own country, empty = no data. Regenerate rather than edit by hand.\n */\n'
      '(function (root) {\n'
      "  root.VPC_VISA_UPDATED = '17 February 2026';\n"
      '  root.VPC_VISA_DESTS = ' + json.dumps(','.join(order)) + ';\n'
      '  root.VPC_VISA_DATA = ' + json.dumps(rows, sort_keys=True).replace('", "', '",\n    "') + ';\n'
      "})(typeof self !== 'undefined' ? self : globalThis);\n")
open(out, 'w', encoding='utf-8').write(js)
print(len(rows), 'passports x', len(order), 'destinations;', len(js.encode()) // 1024, 'KB; unknown values:', unknown)
