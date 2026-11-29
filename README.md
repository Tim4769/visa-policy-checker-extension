# Visa Policy Checker

**Know before you fly.** A Chrome extension prototype that shows visa and entry requirements in a side panel next to
your flight search. It reads the route from the booking site, checks it against your passport, residence and the
visas you already hold, and links to the source to confirm.

> **Prototype only.** The answers are not verified. Do not rely on them for real travel decisions.

## Install

Works in Chrome 116 or newer, and in Edge, Brave and Arc.

1. Clone this repository.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the repository folder.
3. Pin the extension from the puzzle-piece menu, then click its icon to open the side panel.
4. In **Profile**, click **Load Natasha Belova** or enter your own details.
5. Search on Google Flights, or click **Open the demo booking page** at the bottom of the panel.

After changing any file, click reload ↻ on the extension's card in `chrome://extensions`.

## Features

### Route detection

The panel fills in the route as you search and updates within about a second when you change it. **Re-scan page**
forces a fresh read, and the From, To and Connection boxes can always be corrected by hand.

- **Built-in sites (20):** Google Flights, Kayak, Momondo, Expedia, Orbitz, Travelocity, Priceline, Skyscanner,
  Trip.com, Booking.com flights, United, Delta, American Airlines, JetBlue, Alaska Airlines, Southwest, Air Canada,
  British Airways, ANA and JAL.
- **Other sites:** **Allow route detection on all websites** asks Chrome for permission. **Limit to booking sites**
  (Profile → Your data) removes it.
- **What it reads, in order:** the search link (including United's `?f=&t=` and American's `slices=`), labeled search
  boxes ("Where from? Pittsburgh PIT", or just "Portland"), booking data on confirmation pages, the tab title, and the
  flight results ("AUS–ABQ").
- **Airports:** 4,028 airports with scheduled flights, matched by code or city name.

### Visa answers

Covers 199 passports × 199 destinations. Each answer comes from the first of these that applies:

1. **Your profile:** domestic flight, your own country, your country of residence, or a visa you already hold for
   that destination.
2. **Hand-checked rules** for Japan, the UK, Canada, Mexico and the U.S., for 9 passports (U.S., Japan, UK, Canada,
   Mexico, China, India, South Korea and Belarus). These link to official government pages and have a green note.
3. **The Passport Index dataset** for every other pair. These answers have an amber note with the dataset's date.

On top of the dataset, **held-visa exceptions** apply to any passport. For example, Mexico generally accepts a valid
U.S., Canada, Japan, UK or Schengen visa, and a U.S. green card replaces a Canada visa or eTA. If the route has a
connection, the panel warns that transit rules are not checked.

| Banner | Color | Meaning |
|---|---|---|
| *[Country]* visa needed before travel | Red | Visa required |
| *[Country]* e-visa needed before travel | Red | Online visa required |
| Entry not currently allowed for this passport | Red | No admission |
| UK ETA / Canada eTA / U.S. ESTA / Electronic travel authorization needed before travel | Amber | Online travel authorization required |
| Visa on arrival in *[country]* | Amber | Visa issued at the airport |
| Visa may not be needed: conditions apply | Amber | A held visa or green card may replace the visa |
| No visa needed for a short visit | Green | Visa-free (days shown when known) |
| Domestic flight: no visa check | Green | Both airports in one country |
| Entering your own country | Green | Destination matches your passport |
| Check your *[country]* visa covers this trip | Blue | You hold a visa for that country |
| Returning to where you live | Blue | Destination is your country of residence |
| Not covered by this prototype yet | Gray | Unknown airport or no data |

### Profile

Passport, country of residence, and visas already held: U.S. visa, U.S. green card, Japan visa, UK visa, Canada visa
and Schengen visa. **Load Natasha Belova** fills in an example persona: a fictional F-1 student from Belarus, living in
the U.S., with a valid U.S. visa.

### Saved trips and alerts

**Save this trip & follow updates** stores a trip and its answer. Saved trips are rechecked every 12 hours, and
**Recheck now** runs the check immediately. If an answer changes, Chrome shows a notification and the trip is marked
"Changed" until you click **Mark reviewed**. For demos, **Simulate a policy change** triggers this and **Reset demo**
undoes it.

### Privacy

The profile and saved trips stay in `chrome.storage.local`, and nothing is sent to a server. On booking pages, the
extension reads only the flight route. **Delete all my data** clears everything.

### Demo booking page

A mock flight search styled like the concept poster. Changing a dropdown updates the panel immediately, so the demo
works without a live booking site.

## Data sources

| File | Contents | Source | License |
|---|---|---|---|
| `airports-data.js` | 4,028 airports, 249 country names | [OurAirports](https://ourairports.com/) via its [data mirror](https://github.com/davidmegginson/ourairports-data), downloaded 22 Nov 2026 | Public domain |
| `visa-data.js` | Visa requirements, 199 × 199 | [imorte/passport-index-data](https://github.com/imorte/passport-index-data) (from passportindex.org), updated 17 Feb 2026 | MIT, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) |
| `rules.js` | Hand-checked rules and official links | Government websites, reviewed Nov 2026 | Part of this project |

To regenerate the data files, download the source CSVs and run the scripts in `tools/`. Usage is at the top of each.

## Limitations

- **Not verified.** The hand-checked rules are a small sample, and the dataset is third-party and about nine months
  old.
- **Short visits only.** Transit, length of stay, passport validity and purpose of travel are not checked.
- **First flight only.** Round trips and multi-city searches are checked for the first flight.
- **Booking sites change.** A redesign can break detection; the route can still be entered by hand.
- **Simulated alerts.** Rechecks use the bundled data, not live official sources.

## Future work

- **Commercial visa data API.** A real product should replace the bundled dataset with a licensed service. Both need
  a paid license and a small backend to keep API keys out of the extension.
  - **[IATA Timatic](https://www.iata.org/en/publications/timatic/)** is what airlines check at the gate. It covers
    transit, passport validity, held visas and residence permits, so answers would match the airline's.
  - **[Sherpa](https://www.joinsherpa.com/)** offers a travel requirements API for travel products, including e-visa
    applications.
- **Real change detection.** A scheduled backend job could check official sources and alert users after a person
  confirms the change.
- **AI-assisted summaries.** Explain official guidance in plain language while keeping its conditions and a link to
  the source.
- **Transit and multi-leg trips.** Check every connection, not only the destination.
- **Stronger privacy.** Encrypt the stored profile and keep only the fields each check needs.
- **Chrome Web Store release** once the data source and privacy policy are settled.

## Project structure

```
manifest.json          Extension manifest (Manifest V3)
background.js          Opens the side panel, rechecks saved trips, manages "all websites" access
sidepanel.html/css/js  Check, Profile and Saved trips panel
detector.js            Finds the route on a booking page
content.js             Runs the detector on booking pages and sends live updates
rules.js               Visa rules engine and airport/city lookups
airports-data.js       Generated airport list
visa-data.js           Generated visa dataset
demo.html/css/js       Demo booking page
icons/                 Extension icons
tools/                 Scripts that regenerate the data files
tests/                 Node tests
```

## Tests

Run from the repository root with Node 18 or newer:

```bash
node tests/test_rules.js . && node tests/test_detect.js . && node tests/test_background.js .
```

The detector tests include data captured from real Google Flights, Expedia and Kayak pages in November 2026.
