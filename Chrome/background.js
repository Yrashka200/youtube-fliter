importScripts("updater.js");

const ALARM_NAME = "check-updates";
const CHECK_INTERVAL_MINUTES = 60;
const UNINSTALL_URL = "https://goodbye-mocha.vercel.app";
const AD_RULESET_ID = "ad_rules";
let watchStatsWriteQueue = Promise.resolve();

function recordWatchTime(entry) {
  const write = watchStatsWriteQueue.then(async () => {
    const result = await chrome.storage.local.get("youtubeWatchStats");
    const stats = result.youtubeWatchStats &&
      typeof result.youtubeWatchStats === "object" &&
      !Array.isArray(result.youtubeWatchStats)
      ? result.youtubeWatchStats
      : {};
    const day = stats[entry.date] &&
      typeof stats[entry.date] === "object" &&
      !Array.isArray(stats[entry.date])
      ? stats[entry.date]
      : {};
    const previous = day[entry.videoId] || {};

    day[entry.videoId] = {
      title: entry.title || previous.title || "Untitled video",
      url: entry.url,
      seconds: (Number(previous.seconds) || 0) + entry.seconds
    };
    stats[entry.date] = day;
    await chrome.storage.local.set({ youtubeWatchStats: stats });
  });

  watchStatsWriteQueue = write.catch((error) => {
    console.error("Failed to save YouTube watch time:", error);
  });
  return write;
}

function isValidWatchTimeEntry(entry) {
  if (!entry || typeof entry !== "object") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date || "")) return false;
  if (!/^[\w-]{11}$/.test(entry.videoId || "")) return false;
  if (!Number.isInteger(entry.seconds) || entry.seconds < 1 || entry.seconds > 60) return false;
  if (typeof entry.title !== "string" || entry.title.length > 500) return false;

  try {
    const url = new URL(entry.url);
    return (url.protocol === "https:" || url.protocol === "http:") &&
      (url.hostname === "youtube.com" || url.hostname.endsWith(".youtube.com"));
  } catch (error) {
    return false;
  }
}

async function applyAdBlock(enabled) {
  try {
    await chrome.declarativeNetRequest.updateEnabledRulesets({
      enableRulesetIds: enabled ? [AD_RULESET_ID] : [],
      disableRulesetIds: enabled ? [] : [AD_RULESET_ID]
    });
  } catch (e) {
    console.warn("Ad rules update failed:", e);
  }
}

chrome.runtime.onInstalled.addListener((details) => {
  chrome.alarms.create(ALARM_NAME, {
    delayInMinutes: 1,
    periodInMinutes: CHECK_INTERVAL_MINUTES
  });

  checkForUpdates();

  if (details.reason === "install") {
    chrome.tabs.create({
      url: chrome.runtime.getURL("welcome.html")
    });
  }

  chrome.runtime.setUninstallURL(UNINSTALL_URL);

  chrome.storage.sync.get(["settings"], (res) => {
    const s = res.settings || {};
    const master = s.blockAds !== false;
    const net = master && s.blockAdsNetwork !== false;
    applyAdBlock(net);
  });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(ALARM_NAME, {
    delayInMinutes: 1,
    periodInMinutes: CHECK_INTERVAL_MINUTES
  });
  checkForUpdates();
  chrome.runtime.setUninstallURL(UNINSTALL_URL);

  chrome.storage.sync.get(["settings"], (res) => {
    const s = res.settings || {};
    const master = s.blockAds !== false;
    const net = master && s.blockAdsNetwork !== false;
    applyAdBlock(net);
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    checkForUpdates();
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.settings) {
    const next = changes.settings.newValue || {};
    const master = next.blockAds !== false;
    const net = master && next.blockAdsNetwork !== false;
    applyAdBlock(net);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "recordWatchTime") {
    if (!isValidWatchTimeEntry(msg.entry)) {
      sendResponse({ ok: false, error: "Invalid watch time entry" });
      return;
    }
    recordWatchTime(msg.entry).then(
      () => sendResponse({ ok: true }),
      () => sendResponse({ ok: false, error: "Could not save watch time" })
    );
    return true;
  }
  if (msg.type === "checkForUpdates") {
    checkForUpdates().then(state => sendResponse(state));
    return true;
  }
  if (msg.type === "applyAdBlock") {
    applyAdBlock(!!msg.enabled).then(() => sendResponse({ ok: true }));
    return true;
  }
});