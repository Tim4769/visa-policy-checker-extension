// Demo booking page: keep the chosen route selected and show fake results.
const params = new URLSearchParams(location.search);
const from = params.get('from');
const to = params.get('to');

if (from) document.getElementById('from').value = from;
if (to) document.getElementById('to').value = to;

// Live detection: tell the side panel as soon as you change a box, before pressing Search
// (the same message the content script sends on real booking sites).
function reportRoute() {
  const route = {
    from: document.getElementById('from').value,
    to: document.getElementById('to').value,
    method: 'the search boxes'
  };
  chrome.runtime.sendMessage({ type: 'route-detected', route, page: 'demo' }).catch(() => {});
}
document.getElementById('from').addEventListener('change', reportRoute);
document.getElementById('to').addEventListener('change', reportRoute);

if (from && to) {
  const results = document.getElementById('results');
  for (const [airline, time] of [['Example Air', '11:05 → 14:30+1'], ['Sample Airways', '17:40 → 21:15+1']]) {
    const row = document.createElement('div');
    row.className = 'flight';
    const label = document.createElement('span');
    const b = document.createElement('b');
    b.textContent = airline;
    label.append(b, document.createTextNode(` · ${from} → ${to} · ${time}`));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Select';
    row.append(label, btn);
    results.appendChild(row);
  }
  document.title = `${from} to ${to} · Demo booking site`;
}
