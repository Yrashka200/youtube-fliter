const SEEN_KEY = "seenNotifications";

async function loadNotifications() {
  let notifications = [];

  try {
    const result = await chrome.storage.local.get("updateState");
    const state = result.updateState;
    if (state && Array.isArray(state.notifications)) {
      notifications = state.notifications;
    }
  } catch (error) {
    console.warn("updateState read failed:", error);
  }

  try {
    const response = await fetch(chrome.runtime.getURL("notifications.json"), { cache: "no-store" });
    if (!response.ok) throw new Error("Failed to load notifications");
    const data = await response.json();
    if (!Array.isArray(data.notifications)) return notifications;

    const merged = [...notifications];
    const knownIds = new Set(merged.map(notification => notification.id));
    data.notifications.forEach(notification => {
      if (knownIds.has(notification.id)) return;
      merged.push(notification);
      knownIds.add(notification.id);
    });
    return merged;
  } catch (error) {
    console.warn("Notifications load failed:", error);
    return notifications;
  }
}

async function getSeenNotifications() {
  const result = await chrome.storage.local.get(SEEN_KEY);
  return Array.isArray(result[SEEN_KEY]) ? result[SEEN_KEY] : [];
}

async function setSeenNotifications(ids) {
  await chrome.storage.local.set({ [SEEN_KEY]: [...new Set(ids)] });
}

function isOneTimeImageNotification(notification) {
  return notification.type === 2 || notification.type === 3;
}

function getNotificationImage(notification) {
  if (notification.type === 2 && typeof notification.imagePath === "string" && notification.imagePath) {
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(notification.imagePath);
    } catch (error) {
      console.warn("Invalid notification image path:", notification.imagePath);
      return null;
    }

    if (
      notification.imagePath.startsWith("/") ||
      decodedPath.split(/[\\/]/).some(part => part === "..")
    ) {
      console.warn("Notification image path must be relative to the extension:", notification.imagePath);
      return null;
    }

    return chrome.runtime.getURL(notification.imagePath);
  }

  if (notification.type === 3 && typeof notification.imageUrl === "string" && notification.imageUrl) {
    try {
      const url = new URL(notification.imageUrl);
      if (url.protocol === "https:" || url.protocol === "http:") return url.href;
    } catch (error) {
      console.warn("Invalid notification image URL:", notification.imageUrl);
      return null;
    }
    console.warn("Notification image URL must use HTTP or HTTPS:", notification.imageUrl);
  }

  return null;
}

window.notificationData = Object.freeze({
  load: loadNotifications,
  getSeen: getSeenNotifications,
  setSeen: setSeenNotifications,
  isOneTimeImage: isOneTimeImageNotification,
  getImage: getNotificationImage
});

const notificationBell = document.getElementById("bellBtn");

async function updateNotificationBadge() {
  if (!notificationBell) return;

  try {
    const [items, seen] = await Promise.all([loadNotifications(), getSeenNotifications()]);
    notificationBell.classList.toggle("has-new", items.some(item => !seen.includes(item.id)));
  } catch (error) {
    console.error("Could not update notification badge:", error);
  }
}

if (notificationBell) {
  notificationBell.addEventListener("click", async () => {
    try {
      await chrome.tabs.create({
        url: chrome.runtime.getURL("notification-center.html"),
        active: true
      });
    } catch (error) {
      console.error("Could not open notification center:", error);
    }
  });
  updateNotificationBadge();
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.updateState || changes[SEEN_KEY])) {
    updateNotificationBadge();
  }
});
