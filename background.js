/* Visa Policy Checker: background service worker.
 * - Opens the side panel when the toolbar icon is clicked.
 * - Rechecks saved trips on a schedule and notifies when their guidance changes.
 */
importScripts('airports-data.js', 'visa-data.js', 'territories.js', 'rules.js', 'travelers.js', 'transit.js');

const RECHECK_ALARM = 'recheck-saved-trips';

const ALL_SITES = 'https://*/*';
const ALL_SITES_SCRIPT_ID = 'vpc-all-sites';

function setup() {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
  chrome.alarms.get(RECHECK_ALARM, (a) => {
    if (!a) chrome.alarms.create(RECHECK_ALARM, { periodInMinutes: 12 * 60 });
  });
  syncAllSitesDetector();
}

// When the user allows "all websites", run the route detector on every https page too.
async function syncAllSitesDetector() {
  try {
    const granted = await chrome.permissions.contains({ origins: [ALL_SITES] });
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [ALL_SITES_SCRIPT_ID] });
    const script = {
      id: ALL_SITES_SCRIPT_ID,
      matches: [ALL_SITES],
      js: ['airports-data.js', 'territories.js', 'rules.js', 'itinerary.js', 'detector.js', 'content.js'],
      runAt: 'document_idle'
    };
    if (granted && existing.length === 0) {
      await chrome.scripting.registerContentScripts([script]);
    } else if (granted && (existing[0].js || []).join() !== script.js.join()) {
      // Registered by an older version of the extension with a different file list.
      await chrome.scripting.updateContentScripts([script]);
    } else if (!granted && existing.length > 0) {
      await chrome.scripting.unregisterContentScripts({ ids: [ALL_SITES_SCRIPT_ID] });
    }
  } catch (err) {
    console.error('Could not update the all-sites detector', err);
  }
}

chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);
chrome.permissions.onAdded.addListener(syncAllSitesDetector);
chrome.permissions.onRemoved.addListener(syncAllSitesDetector);

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === RECHECK_ALARM) recheckSavedTrips();
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'recheck') {
    recheckSavedTrips().then(sendResponse);
    return true; // keep the channel open for the async response
  }
  return false;
});

async function recheckSavedTrips() {
  const { savedTrips = [], demoOverrides = {} } = await chrome.storage.local.get(['savedTrips', 'demoOverrides']);
  let newlyChanged = 0;

  for (const t of savedTrips) {
    // Use the profile details saved with the trip, so editing your profile later
    // doesn't look like a policy change.
    const checked = self.VPCTransit.checkTrip(t.profile, t, demoOverrides);
    const result = checked.main;
    const differs = self.VPCTransit.hasChanged(checked, t.snapshot);

    if (differs && !t.change) {
      newlyChanged++;
      t.change = {
        detectedAt: Date.now(),
        headline: result.headline,
        note: result.changeNote || (result.headline === t.snapshot.headline
          ? 'A layover or return answer changed.'
          : `${t.snapshot.headline} → ${result.headline}`)
      };
      chrome.notifications.create(`trip-${t.id}`, {
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title: `Policy update: ${t.from} → ${t.to}`,
        message: t.change.note,
        priority: 1
      });
    } else if (!differs) {
      t.change = null;
    }
    t.lastChecked = Date.now();
  }

  await chrome.storage.local.set({ savedTrips });
  return { checked: savedTrips.length, newlyChanged };
}
