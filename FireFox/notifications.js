const SEEN_KEY = "seenNotifications";

async function loadNotifications() {
  let notifications = [];

  try {
    const result = await browser.storage.local.get("updateState");
    const state = result.updateState;
    if (state && Array.isArray(state.notifications)) {
      notifications = state.notifications;
    }
  } catch (error) {
    console.warn("updateState read failed:", error);
  }

  try {
    const response = await fetch(browser.runtime.getURL("notifications.json"), { cache: "no-store" });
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
  const result = await browser.storage.local.get(SEEN_KEY);
  return Array.isArray(result[SEEN_KEY]) ? result[SEEN_KEY] : [];
}

async function setSeenNotifications(ids) {
  await browser.storage.local.set({ [SEEN_KEY]: [...new Set(ids)] });
}

function appendNotificationMessage(container, text, link, linkText) {
  const message = String(text || "");
  const label = String(linkText || link || "");
  let url;

  try {
    url = new URL(link);
  } catch (error) {
    container.textContent = message;
    return;
  }

  const index = label ? message.indexOf(label) : -1;
  if (!label || index < 0 || !["http:", "https:"].includes(url.protocol)) {
    container.textContent = message;
    return;
  }

  const anchor = document.createElement("a");
  anchor.href = url.href;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.textContent = label;
  container.append(document.createTextNode(message.slice(0, index)), anchor,
    document.createTextNode(message.slice(index + label.length)));
}

async function renderNotifications() {
  const panel = document.getElementById("notifPanel");
  if (!panel) return;

  const items = await loadNotifications();
  const seen = await getSeenNotifications();
  panel.replaceChildren();

  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "notif-empty";
    empty.textContent = "No notifications";
    panel.appendChild(empty);
    return;
  }

  items.forEach(item => {
    const row = document.createElement("div");
    row.className = "notif-item";

    const title = document.createElement("div");
    title.className = "n-title";
    title.textContent = item.title || item.from || "Notification";

    if (item.date) {
      const date = document.createElement("span");
      date.className = "n-date";
      date.textContent = item.date;
      title.appendChild(date);
    }

    const message = document.createElement("div");
    appendNotificationMessage(message, item.message, item.link, item.linkText);
    row.append(title, message);
    panel.appendChild(row);
  });

  const unread = items.some(item => !seen.includes(item.id));
  const bell = document.getElementById("bellBtn");
  bell?.classList.toggle("has-new", unread);
}

async function updateNotificationBadge() {
  const bell = document.getElementById("bellBtn");
  if (!bell) return;

  try {
    const [items, seen] = await Promise.all([loadNotifications(), getSeenNotifications()]);
    bell.classList.toggle("has-new", items.some(item => !seen.includes(item.id)));
  } catch (error) {
    console.error("Could not update notification badge:", error);
  }
}

const bell = document.getElementById("bellBtn");
if (bell) {
  bell.addEventListener("click", async () => {
    const panel = document.getElementById("notifPanel");
    if (!panel) return;

    panel.classList.toggle("open");
    if (panel.classList.contains("open")) {
      await renderNotifications();
      const items = await loadNotifications();
      await setSeenNotifications(items.map(item => item.id));
      await updateNotificationBadge();
    }
  });

  updateNotificationBadge();
}

browser.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.updateState || changes[SEEN_KEY])) {
    updateNotificationBadge();
  }
});

renderNotifications();
