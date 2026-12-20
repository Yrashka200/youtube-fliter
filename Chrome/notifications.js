const SEEN_KEY = "seenNotifications";
let isOpeningFullscreenNotification = false;

async function loadNotifications() {
  let notifications = [];

  try {
    const res = await chrome.storage.local.get(["updateState"]);
    const state = res.updateState;
    if (state && Array.isArray(state.notifications) && state.notifications.length > 0) {
      notifications = state.notifications;
    }
  } catch (e) {
    console.warn("updateState read failed:", e);
  }

  try {
    const res = await fetch(chrome.runtime.getURL("notifications.json"), { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to load notifications");
    const data = await res.json();
    if (!Array.isArray(data.notifications)) return notifications;

    const merged = [...notifications];
    const knownIds = new Set(merged.map(notification => notification.id));
    data.notifications.forEach(notification => {
      if (knownIds.has(notification.id)) return;
      merged.push(notification);
      knownIds.add(notification.id);
    });
    return merged;
  } catch (e) {
    console.warn("Notifications load failed:", e);
    return notifications;
  }
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function linkify(text, link, linkText) {
  const safe = escapeHtml(text);
  if (!link) return safe;
  const target = escapeHtml(linkText || link);
  const url = escapeHtml(link);
  const needle = escapeHtml(linkText || link);
  return safe.replace(needle, `<a href="${url}" target="_blank" rel="noopener">${target}</a>`);
}

function getNotificationImage(notification) {
  if (notification.type === 2 && typeof notification.imagePath === "string" && notification.imagePath) {
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(notification.imagePath);
    } catch (e) {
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
      if (url.protocol === "https:" || url.protocol === "http:") {
        return url.href;
      }
    } catch (e) {
      console.warn("Invalid notification image URL:", notification.imageUrl);
      return null;
    }

    console.warn("Notification image URL must use HTTP or HTTPS:", notification.imageUrl);
    return null;
  }

  return null;
}

function isFullscreenNotification(notification) {
  return notification.type === 2 || notification.type === 3;
}

async function getSeen() {
  const res = await chrome.storage.local.get([SEEN_KEY]);
  return Array.isArray(res[SEEN_KEY]) ? res[SEEN_KEY] : [];
}

async function setSeen(ids) {
  await chrome.storage.local.set({ [SEEN_KEY]: ids });
}

function updateUnreadIndicator(bell, items, seen) {
  if (!bell) return;
  bell.classList.toggle("has-new", items.some(item => !seen.includes(item.id)));
}

async function renderNotifications() {
  const panel = document.getElementById("notifPanel");
  const bell = document.getElementById("bellBtn");
  if (!panel || !bell) return;

  const items = await loadNotifications();
  const seen = await getSeen();

  updateUnreadIndicator(bell, items, seen);

  const visibleItems = items.filter(n => !isFullscreenNotification(n));
  if (visibleItems.length === 0) {
    panel.innerHTML = `<div class="notif-empty">No messages.</div>`;
  } else {
    panel.innerHTML = visibleItems
      .map(n => {
        const body = linkify(n.message || "", n.link, n.linkText);
        return `
          <div class="notif-item">
            <div class="n-title">
              ${escapeHtml(n.title || "Message")}
              ${n.date ? `<span class="n-date">${escapeHtml(n.date)}</span>` : ""}
            </div>
            <div>${body}</div>
          </div>
        `;
      })
      .join("");
  }

  await showNextFullscreenNotification(items, seen);
}

async function showNextFullscreenNotification(items, seen) {
  if (isOpeningFullscreenNotification) return;

  const notification = items.find(item =>
    isFullscreenNotification(item) && !seen.includes(item.id)
  );
  if (!notification) return;

  const imageSource = getNotificationImage(notification);
  if (!imageSource) return;

  isOpeningFullscreenNotification = true;
  let seenBeforeOpening;
  try {
    const currentSeen = await getSeen();
    seenBeforeOpening = currentSeen;
    const updatedSeen = [...new Set([...currentSeen, notification.id])];
    await setSeen(updatedSeen);
    updateUnreadIndicator(document.getElementById("bellBtn"), items, updatedSeen);

    const viewerUrl = new URL(
      chrome.runtime.getURL("notification-viewer.html")
    );
    viewerUrl.searchParams.set("src", imageSource);
    viewerUrl.searchParams.set("alt", notification.title || "Notification image");

    await chrome.tabs.create({
      url: viewerUrl.href,
      active: true
    });
  } catch (error) {
    if (seenBeforeOpening) {
      try {
        await setSeen(seenBeforeOpening);
        updateUnreadIndicator(document.getElementById("bellBtn"), items, seenBeforeOpening);
      } catch (storageError) {
        console.error("Could not restore notification read state:", storageError);
      }
    }
    console.error("Could not open full-screen notification:", error);
  } finally {
    isOpeningFullscreenNotification = false;
  }
}

document.getElementById("bellBtn").addEventListener("click", async () => {
  const panel = document.getElementById("notifPanel");
  const bell = document.getElementById("bellBtn");

  panel.classList.toggle("open");

  if (panel.classList.contains("open")) {
    const items = await loadNotifications();
    const seen = await getSeen();
    const ids = items
      .filter(n => !isFullscreenNotification(n))
      .map(n => n.id);
    const updatedSeen = [...new Set([...seen, ...ids])];
    await setSeen(updatedSeen);
    updateUnreadIndicator(bell, items, updatedSeen);
  }
});


chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.updateState) {
    renderNotifications();
  }
});

renderNotifications();
