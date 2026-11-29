# Visa Policy Checker

**Know before you fly.** A Chrome extension prototype that shows visa and entry requirements in a side panel next to
your flight search. It reads the route from the booking site, matches it against your passport, residence and the
visas you already hold, and links to the source that should be checked before travel.

This is a prototype built to test the concept. The visa answers are not verified and must not be used for real travel
decisions.

## What it does

- **Detects your route while you search.** On Google Flights, Kayak, Expedia, Skyscanner and 16 other booking and airline
  sites, the panel fills in the route as you search or change it. You can also allow it on every website.
- **Answers for any passport and destination.** 199 passports × 199 destinations, plus domestic flights.
- **Shows where each answer came from.** Hand-checked rules are marked green; answers from the third-party dataset are
  marked amber with the dataset's date.
- **Follows saved trips.** It rechecks saved trips every 12 hours and sends a Chrome notification when an answer changes.
  **Simulate a policy change** on the Saved trips tab demonstrates this.
- **Keeps data local.** The profile and saved trips stay in `chrome.storage.local`. Nothing is sent to a server, and
  **Delete all my data** clears everything.
- **Includes a demo.** A built-in demo booking page and an example persona (Natasha Belova, a fictional F-1 student
  from Belarus) make it easy to show without relying on a live booking site.

## Install (Chrome 116+, also Edge, Brave and Arc)

1. Clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the repository folder.
4. Pin the extension from the puzzle-piece menu, then click its icon to open the side panel.
5. In **Profile**, click **Load Natasha Belova** or enter your own passport, residence and visas.
6. Search on Google Flights, or click **Open the demo booking page** at the bottom of the panel.

After changing any file, click the reload ↻ icon on the extension's card in `chrome://extensions`.

## How it works

### Route detection

`detector.js` and `content.js` run on supported booking sites. They watch the search form, the address and the tab
title, and send the route to the side panel whenever it changes. The detector checks these signals in order and uses
the first one that gives a complete route:

1. The search link (Kayak, Skyscanner, Expedia, United `?f=&t=`, American `slices=`, generic `from=`/`to=`)
2. Labeled search boxes, such as Google Flights' "Where from? Pittsburgh PIT", or just "Portland" when a city is picked
3. schema.org booking data on confirmation pages
4. The tab title, such as "Pittsburgh to Tokyo"
5. The flight results, such as "PDX … ABQ" rows or "AUS–ABQ"

The panel always shows the detected route in editable boxes, so a wrong detection can be corrected by hand.

### Visa answers

`rules.js` decides each answer in this order:

1. **From the profile:** domestic flights, entering your own country, returning to your country of residence, or a
   visa you already hold for that destination.
2. **Hand-checked rules:** Japan, the UK, Canada, Mexico and the U.S. as destinations, for 9 passports (U.S., Japan,
   UK, Canada, Mexico, China, India, South Korea and Belarus). Each links to an official government page.
3. **Dataset:** every other passport and destination pair, from the Passport Index dataset. These answers are
   labeled as third-party and dated.
4. **Held-visa exceptions** that a country-by-country table cannot capture, applied to any passport. For example,
   Mexico generally accepts a valid U.S., Canada, Japan, UK or Schengen visa, and a U.S. green card replaces a Canada
   visa or eTA.

## Data sources

| File | Contents | Source | License |
|---|---|---|---|
| `airports-data.js` | 4,028 airports with scheduled flights, 249 country names | [OurAirports](https://ourairports.com/) via its [data mirror](https://github.com/davidmegginson/ourairports-data), downloaded 22 Nov 2026 | Public domain |
| `visa-data.js` | Visa requirements, 199 × 199 | [imorte/passport-index-data](https://github.com/imorte/passport-index-data) (data from passportindex.org), last updated 17 Feb 2026 | MIT, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) |
| `rules.js` | Hand-checked rules and official links | Government websites, reviewed Nov 2026 | Part of this project |

To regenerate the data files, download the source CSVs and run the scripts in `tools/` (usage is at the top of each).

## Limitations

- **Not verified for travel.** The hand-checked rules are a small sample, and the dataset is third-party and about nine
  months old. Every answer should be confirmed with the official source.
- **Short visits only.** Transit rules are flagged but not checked. Length of stay, passport validity and purpose of
  travel are not modeled.
- **Only the first flight is checked.** For round trips and multi-city searches, the extension checks only the first flight.
- **Booking sites change.** A site redesign can break detection. The route can always be entered by hand.
- **Policy-change alerts are simulated.** The extension rechecks saved trips against its bundled data. It does not
  yet fetch updates from official sources.

## Future work

- **Commercial visa data API.** For a real product, the bundled dataset should be replaced with a licensed service:
  - **[IATA Timatic](https://www.iata.org/en/publications/timatic/)** is what airlines check at the gate before
    boarding. It covers transit, passport validity, visas already held and residence permits, so the extension's
    answer would match the airline's.
  - **[Sherpa](https://www.joinsherpa.com/)** offers a travel requirements API aimed at travel products, including
    e-visa applications.

  Both are paid and need a license. They would also need a small backend to keep API keys out of the extension.
- **Real change detection.** A scheduled backend job could check official sources, compare versions, and alert users
  about saved trips only after a person confirms the change.
- **Transit and multi-leg trips.** Check every connection, not only the destination.
- **Stronger privacy.** Encrypt the stored profile and keep only the fields each check needs.
- **Chrome Web Store release** after the data source and privacy policy are settled.

## Project structure

```
manifest.json          Extension manifest (Manifest V3)
background.js          Opens the side panel, rechecks saved trips, manages "all websites" access
sidepanel.html/css/js  The Check, Profile and Saved trips panel
detector.js            Reads a booking page and finds the route
content.js             Runs the detector on booking pages and sends live updates
rules.js               Visa rules engine and airport/city lookups
airports-data.js       Generated airport list
visa-data.js           Generated visa dataset
demo.html/css/js       Demo booking page
icons/                 Extension icons
tools/                 Scripts that regenerate the data files
tests/                 Node tests for the rules, detector and background worker
```

## Tests

Run from the repository root with Node 18 or newer:

```bash
node tests/test_rules.js .
```

```bash
node tests/test_detect.js .
```

```bash
node tests/test_background.js .
```

The detector tests include signals captured from real Google Flights, Expedia and Kayak pages in November 2026.
