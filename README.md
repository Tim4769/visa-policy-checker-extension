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
4. In **Travelers**, click **Add Natasha** or **New**.
5. Search on Google Flights, or click **Open the demo booking page** under **About the data**.

After changing any file, click reload ↻ on the extension's card in `chrome://extensions`.

## Features

### Route detection

The panel fills in the route as you search and updates within about a second when you change it. **Refresh**
forces a fresh read, and **Edit** corrects the route by hand.

- **Built-in sites (20):** Google Flights, Kayak, Momondo, Expedia, Orbitz, Travelocity, Priceline, Skyscanner,
  Trip.com, Booking.com flights, United, Delta, American Airlines, JetBlue, Alaska Airlines, Southwest, Air Canada,
  British Airways, ANA and JAL.
- **Other sites:** **Allow all websites** (Travelers, under Privacy) asks Chrome for permission. **Limit to booking
  sites** removes it.
- **What it reads, in order:** the flights selected on Google Flights, a site's search link (Kayak, Skyscanner,
  Expedia), labeled search boxes ("Where from? Pittsburgh PIT", or just "Portland"), other search links (United's
  `?f=&t=`, American's `slices=`), booking data on confirmation pages, the tab title, and the flight results
  ("AUS–ABQ").
- **Connections:** opening or selecting a flight fills in every layover, for both directions of a round trip. Google
  Flights is read from its link once a flight is selected. On other sites, the clicked result is read. If a layover
  cannot be read, the panel says so.
- **Airports:** 4,028 airports with scheduled flights, matched by code or city name.

### Visa answers

Every airport and country gives every passport an answer or an official place to look it up. Type a city, country or
airport code. Each answer is worked out in this order:

1. **Your profile:** domestic flight, your own country, your country of residence, or a visa you already hold for
   that destination.
2. **The Passport Index dataset**, 199 passports × 199 destinations. `territories.js` covers places it leaves out, such as
   Greenland, Aruba and Martinique, mostly from official pages.
3. **Visas already held**, which a country-by-country table cannot capture. For example, Mexico generally accepts a valid
   U.S., Canada, Japan, UK or Schengen visa, and a U.S. green card replaces a Canada visa or eTA. These two are
   hand-written and not checked. Japan's eVISA depends on where the traveler lives and comes from its official page.

The trip is drawn as a route line. Each stop has a marker and a short answer, and opens to show details, links and the
source. One line at the top sums it up, such as "1 to sort out, 2 to check".

| Marker | Meaning |
|---|---|
| Red ! | Needed before travel, such as a visa or an online authorization, or entry not allowed |
| Amber ? | Check this: a visa on arrival, a possible exemption, or a layover without a rule |
| Green ✓ | No visa needed, no border check, or the traveler's own country |
| Blue i | The traveler holds a visa or lives there |
| Gray – | Unknown airport or no data |

### Personal checklist

What the traveler must get appears first, in a red caution box. Items to confirm follow in an amber box. Each item can be ticked off and
shows its source in bold with how far to trust it.

Every item also gives a personal reason, such as "You have a U.S. visa, but not a Japan visa" or "Your Canada visa would
work, but it expires Jan 5, 2027". Nothing is scripted per person: `advice.js` tries each document against the rules, with
and without it, and tries common documents the traveler does not have. Only the UK layover rule lists every exempting
document, so only it can say that a document does not change the answer.

### Connections and return flights

Every stop gets its own answer. One visa that covers several stops is counted once.

- **Transit rules** for the U.S., Canada, the UK and the Schengen Area come from official pages, read on 30 November
  2026. The ESTA rule and the EU visa exemptions come from search summaries of official guidance and are labeled that
  way. The rules consider held visas, such as a valid U.S. visa for a UK airside connection.
- **Other countries** have no transit rule here, so the panel shows what leaving the airport would take, from the same
  rules and dataset, and says to ask the airline about staying airside.
- **When connecting means entering:** a flight inside the same country or the Schengen Area (CDG → AMS), or a change of
  airports (LHR → LGW), is checked with entry rules instead.
- **Return flights** are checked too, including arriving back.

### Travelers and documents

Create any number of travelers with a name, a passport and its expiration date, where they live, and their documents: a
visa, residence permit or permanent residence from any country. Document numbers are never asked for.

- **Turn a document on or off** to see what changes. Edits apply immediately.
- **Duplicate** a traveler to try another combination. **Same trip for** shows every traveler's result side by side.
- **Expiration dates** are compared with each direction's travel date. Expired documents are ignored and flagged, and a
  passport expiring within six months is flagged as a reminder.
- **Add Natasha** adds the example persona: a fictional F-1 student from Belarus with a U.S. visa.

### Saved trips and alerts

**Save trip** keeps a trip, its traveler and its answer. Saved trips are rechecked every 12 hours, or with **Check now**. If
an answer changes, Chrome shows a notification and the trip is marked until you click **Mark reviewed**. **Demo tools** can
simulate a policy change and reset it.

### Privacy

Travelers and saved trips stay in `chrome.storage.local`, and nothing is sent to a server. On booking pages, the
extension reads only the flight route and its stops. **Delete all my data** clears everything.

### Demo booking page

A mock flight search styled like the concept poster. Changing a dropdown updates the panel immediately, so the demo
works without a live booking site.

## Data sources

| File | Contents | Source | License |
|---|---|---|---|
| `airports-data.js` | 4,028 airports, 249 country names | [OurAirports](https://ourairports.com/) via its [data mirror](https://github.com/davidmegginson/ourairports-data), downloaded 22 Nov 2026 | Public domain |
| `visa-data.js` | Visa requirements, 199 × 199 | [imorte/passport-index-data](https://github.com/imorte/passport-index-data) (from passportindex.org), updated 17 Feb 2026 | MIT, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) |
| `rules.js` | Held-visa exceptions | Japan from its [eVISA page](https://www.mofa.go.jp/j_info/visit/visa/visaonline.html), read 30 Nov 2026. Canada and Mexico not checked | Part of this project |
| `transit.js` | Transit rules | [U.S.](https://common.usembassy.gov/en/c1-visa/), [Canada](https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/transit.html), [UK](https://www.legislation.gov.uk/uksi/2014/2702), [EU](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A02009R0810-20240611), read 30 Nov 2026 | Part of this project |

To regenerate the data files, download the source CSVs and run the scripts in `tools/`. Usage is at the top of each.

## Limitations

- **Not verified.** The dataset is third-party and about nine months old, and it goes by nationality only. Where you
  live or which visas you hold can change the real answer.
- **Eleven small places** (such as Bermuda, the Cayman Islands and Gibraltar) link to their official site instead of giving an
  answer, and a few with no government page here link to the IATA Travel Centre. Cocos, Christmas and Norfolk Islands
  use Australia's answer, and Guam, Saipan and the U.S. Virgin Islands use the U.S. answer, without an official check.
- **Short visits only.** Length of stay and purpose of travel are not checked. The passport reminder uses a general
  six-month margin, not each country's rule.
- **Transit is partial.** Countries that add to the EU list, separate tickets and overnight layovers are not modeled.
- **Connections were tested live only on Google Flights.** Kayak was tested with captured text, and other sites were
  not tested.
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
- **More transit rules.** Cover more countries, separate tickets and overnight layovers.
- **Stronger privacy.** Encrypt the stored profile and keep only the fields each check needs.
- **Chrome Web Store release** once the data source and privacy policy are settled.

## Project structure

```
manifest.json          Extension manifest (Manifest V3)
background.js          Opens the side panel, rechecks saved trips, manages "all websites" access
sidepanel.html/css/js  Trip and Saved views
panelTravelers.js      Travelers view
travelers.js           Travelers, documents and expiration dates
detector.js            Finds the route on a booking page
content.js             Runs the detector on booking pages and sends live updates
territories.js         Places the dataset leaves out
rules.js               Visa rules engine and airport/city lookups
itinerary.js           Reads the flights in a chosen itinerary
transit.js             Checks every stop of an itinerary
advice.js              Personal reasons and the checklist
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
node tests/test_rules.js . && node tests/test_detect.js . && node tests/test_itinerary.js . && node tests/test_travelers.js . && node tests/test_everywhere.js . && node tests/test_background.js .
```

The detector tests include data captured from real Google Flights, Expedia and Kayak pages in November 2026.
