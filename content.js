/*
 * Visa Policy Checker: content script (runs after rules.js and detector.js).
 * Watches the booking page and tells the side panel whenever the searched route changes.
 */
(() => {
  'use strict';
  if (self.__vpcContentLoaded) return; // may be injected twice (manifest + "allow on all sites")
  self.__vpcContentLoaded = true;

  let lastKey = '';
  let timer = null;
  let clicked = null; // the last flight clicked: { slices, incomplete, search }

  const searchKey = (route) => (route ? `${route.from}-${route.to}` : '');

  const detect = () => {
    try {
      const signals = self.VPCDetect.collectPageSignals(document, location);
      const search = searchKey(self.VPCDetect.searchedRoute(signals, self.VPC));
      // A new search makes the flight clicked in the old one meaningless.
      if (clicked && search && clicked.search !== search) clicked = null;
      return self.VPCDetect.detectFromSignals(signals, self.VPC, clicked);
    } catch (e) {
      return null;
    }
  };

  // Remember which flight was clicked before the page redraws itself.
  function rememberClickedFlight(event) {
    try {
      const signals = self.VPCDetect.collectPageSignals(document, location);
      const search = self.VPCDetect.searchedRoute(signals, self.VPC);
      if (!search) return;
      const isAirport = (code) => self.VPCDetect.isAirportCode(code, self.VPC);
      const flight =
        self.VPCItinerary.flightAround(event.target, search, isAirport);
      if (flight) clicked = { ...flight, search: searchKey(search) };
    } catch (e) { /* not a readable flight */ }
  }

  function scan() {
    const route = detect();
    const key = route ? JSON.stringify(route) : '';
    if (!key || key === lastKey) return;
    lastKey = key;
    // Nobody may be listening (side panel closed); that's fine.
    chrome.runtime.sendMessage({ type: 'route-detected', route, page: location.hostname }).catch(() => {});
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(scan, ms);
  }

  // The side panel asks for the current route when it opens or you switch tabs.
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'get-route') {
      const route = detect();
      if (route) lastKey = JSON.stringify(route);
      sendResponse({ route, page: location.hostname });
    }
  });

  // Re-scan when you type or pick in the search form, when the page updates,
  // and when single-page sites change the URL or title without reloading.
  document.addEventListener('input', () => schedule(700), true);
  document.addEventListener('change', () => schedule(300), true);
  document.addEventListener('click', (event) => {
    rememberClickedFlight(event);
    schedule(1200);
  }, true);
  new MutationObserver(() => schedule(1000)).observe(document.documentElement, {
    subtree: true, childList: true, attributes: true, attributeFilter: ['aria-label', 'value']
  });
  let href = location.href;
  let title = document.title;
  setInterval(() => {
    if (location.href !== href || document.title !== title) {
      href = location.href;
      title = document.title;
      schedule(300);
    }
  }, 1000);

  scan();
})();
