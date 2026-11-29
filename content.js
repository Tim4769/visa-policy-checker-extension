/*
 * Visa Policy Checker: content script (runs after rules.js and detector.js).
 * Watches the booking page and tells the side panel whenever the searched route changes.
 */
(() => {
  'use strict';
  if (self.__vpcContentLoaded) return; // may be injected twice (manifest + "allow on all sites")
  self.__vpcContentLoaded = true;

  const detect = () => {
    try {
      return self.VPCDetect.detectFromSignals(self.VPCDetect.collectPageSignals(document, location), self.VPC);
    } catch (e) {
      return null;
    }
  };

  let lastKey = '';
  let timer = null;

  function scan() {
    const route = detect();
    const key = route ? `${route.from}-${route.to}-${route.via || ''}` : '';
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
      if (route) lastKey = `${route.from}-${route.to}-${route.via || ''}`;
      sendResponse({ route, page: location.hostname });
    }
  });

  // Re-scan when you type or pick in the search form, when the page updates,
  // and when single-page sites change the URL or title without reloading.
  document.addEventListener('input', () => schedule(700), true);
  document.addEventListener('change', () => schedule(300), true);
  document.addEventListener('click', () => schedule(1200), true);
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
