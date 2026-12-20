(() => {
  const store = window.notificationData;
  const list = document.getElementById("notificationList");
  const unreadCount = document.getElementById("unreadCount");
  const markAllButton = document.getElementById("markAllRead");
  const imageModal = document.getElementById("imageModal");
  const notificationImage = document.getElementById("notificationImage");
  const imageError = document.getElementById("imageError");
  let notifications = [];
  let seen = [];
  let currentFilter = "all";
  let queuedImageIds = new Set();
  let imageQueue = [];
  let imageIsOpen = false;

  function formatTimestamp(notification) {
    const dateValue = typeof notification.date === "string" ? notification.date.trim() : "";
    const timeValue = typeof notification.time === "string" ? notification.time.trim() : "";
    if (!dateValue && !timeValue) return "Date unavailable";

    let date;
    const dateParts = dateValue.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (dateParts) {
      date = new Date(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]), 12);
    } else {
      date = new Date(dateValue);
    }

    const timeParts = timeValue.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (timeParts && !Number.isNaN(date.getTime())) {
      date.setHours(Number(timeParts[1]), Number(timeParts[2]), Number(timeParts[3]) || 0, 0);
    }
    if (Number.isNaN(date.getTime())) {
      return [dateValue, timeValue].filter(Boolean).join(" · ");
    }

    const options = { dateStyle: "medium" };
    if (timeValue) options.timeStyle = "short";
    return new Intl.DateTimeFormat("en-US", options).format(date);
  }

  function makeLink(notification) {
    if (typeof notification.link !== "string" || !notification.link) return null;
    try {
      const url = new URL(notification.link);
      if (url.protocol !== "http:" && url.protocol !== "https:") return null;
      const anchor = document.createElement("a");
      anchor.className = "message-link";
      anchor.href = url.href;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.textContent = notification.linkText || "Open link";
      return anchor;
    } catch (error) {
      console.warn("Invalid notification link:", notification.link);
      return null;
    }
  }

  function renderCard(notification) {
    const isRead = seen.includes(notification.id);
    const card = document.createElement("article");
    card.className = `notification-card${isRead ? "" : " unread"}`;

    const top = document.createElement("div");
    top.className = "card-top";
    const senderLine = document.createElement("div");
    senderLine.className = "sender-line";
    const avatar = document.createElement("span");
    avatar.className = "sender-avatar";
    avatar.setAttribute("aria-hidden", "true");
    const sender = notification.from || "YouTube Feed Filter";
    avatar.textContent = String(sender).trim().charAt(0).toUpperCase() || "Y";
    const senderName = document.createElement("span");
    senderName.className = "sender-name";
    senderName.textContent = sender;
    senderLine.append(avatar, senderName);

    const metadata = document.createElement("div");
    metadata.className = "sender-line";
    const timestamp = document.createElement("time");
    timestamp.className = "timestamp";
    timestamp.textContent = formatTimestamp(notification);
    const state = document.createElement("span");
    state.className = "read-state";
    state.textContent = isRead ? "Read" : "New";
    metadata.append(timestamp, state);
    top.append(senderLine, metadata);
    card.appendChild(top);

    const title = document.createElement("h2");
    title.className = "notification-title";
    title.textContent = notification.title || "Notification";
    card.appendChild(title);

    if (notification.message) {
      const message = document.createElement("div");
      message.className = "notification-message";
      message.textContent = notification.message;
      card.appendChild(message);
    }

    const actions = document.createElement("div");
    actions.className = "card-actions";
    const link = makeLink(notification);
    if (link) actions.appendChild(link);

    const oneTimeImage = store.isOneTimeImage(notification);
    const imageSource = oneTimeImage ? store.getImage(notification) : null;
    if (oneTimeImage && !isRead) {
      const note = document.createElement("span");
      note.className = "unread-count";
      note.textContent = imageSource ? "Image will be shown once" : "Image unavailable";
      actions.appendChild(note);
    }

    if (!oneTimeImage || (!isRead && !imageSource)) {
      const readButton = document.createElement("button");
      readButton.className = "read-button";
      readButton.type = "button";
      readButton.textContent = isRead ? "Mark as unread" : "Mark as read";
      readButton.addEventListener("click", () => toggleRead(notification.id));
      actions.appendChild(readButton);
    }

    if (actions.childElementCount) card.appendChild(actions);
    return card;
  }

  function renderList() {
    list.replaceChildren();
    const visible = notifications.filter(notification => {
      const isRead = seen.includes(notification.id);
      if (store.isOneTimeImage(notification) && isRead) return false;
      return currentFilter !== "unread" || !isRead;
    });

    if (visible.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = currentFilter === "unread"
        ? "There are no unread notifications."
        : "There are no notifications yet.";
      list.appendChild(empty);
      return;
    }

    visible.forEach(notification => list.appendChild(renderCard(notification)));
  }

  function updateSummary() {
    const count = notifications.filter(notification => !seen.includes(notification.id)).length;
    unreadCount.textContent = count ? `Unread: ${count}` : "All caught up";
    markAllButton.disabled = count === 0;
  }

  function queueUnseenImages() {
    notifications.forEach(notification => {
      if (!store.isOneTimeImage(notification) || seen.includes(notification.id) || queuedImageIds.has(notification.id)) {
        return;
      }
      const src = store.getImage(notification);
      if (!src) return;
      queuedImageIds.add(notification.id);
      imageQueue.push({
        id: notification.id,
        src,
        alt: notification.title || "Notification image"
      });
    });
    if (!imageIsOpen && imageQueue.length) showNextImage();
  }

  async function showNextImage() {
    const next = imageQueue.shift();
    if (!next) {
      imageIsOpen = false;
      return;
    }

    imageIsOpen = true;
    seen = [...new Set([...seen, next.id])];
    try {
      await store.setSeen(seen);
    } catch (error) {
      console.error("Could not save notification read state:", error);
    }

    updateSummary();
    renderList();
    imageError.hidden = true;
    notificationImage.hidden = false;
    notificationImage.alt = next.alt;
    notificationImage.src = next.src;
    imageModal.hidden = false;
    document.getElementById("closeImage").focus();
  }

  function closeCurrentImage() {
    imageModal.hidden = true;
    notificationImage.removeAttribute("src");
    imageIsOpen = false;
    window.setTimeout(showNextImage, 0);
  }

  async function toggleRead(id) {
    const nextSeen = seen.includes(id)
      ? seen.filter(seenId => seenId !== id)
      : [...seen, id];
    try {
      await store.setSeen(nextSeen);
      seen = nextSeen;
      updateSummary();
      renderList();
    } catch (error) {
      console.error("Could not update notification read state:", error);
    }
  }

  async function markAllRead() {
    const textNotificationIds = notifications
      .filter(notification => !store.isOneTimeImage(notification))
      .map(notification => notification.id);
    try {
      const nextSeen = [...new Set([...seen, ...textNotificationIds])];
      await store.setSeen(nextSeen);
      seen = nextSeen;
      updateSummary();
      renderList();
    } catch (error) {
      console.error("Could not mark notifications as read:", error);
    }
  }

  async function refresh() {
    try {
      [notifications, seen] = await Promise.all([store.load(), store.getSeen()]);
      updateSummary();
      renderList();
      queueUnseenImages();
    } catch (error) {
      console.error("Could not load notification center:", error);
      list.replaceChildren();
      const errorMessage = document.createElement("div");
      errorMessage.className = "load-error";
      errorMessage.textContent = "Could not load notifications. Refresh the page and try again.";
      list.appendChild(errorMessage);
    }
  }

  document.querySelectorAll("[data-filter]").forEach(button => {
    button.addEventListener("click", () => {
      currentFilter = button.dataset.filter;
      document.querySelectorAll("[data-filter]").forEach(filterButton => {
        filterButton.classList.toggle("active", filterButton === button);
      });
      renderList();
    });
  });
  markAllButton.addEventListener("click", markAllRead);
  document.getElementById("closeImage").addEventListener("click", closeCurrentImage);
  imageModal.addEventListener("click", event => {
    if (event.target === imageModal) closeCurrentImage();
  });
  notificationImage.addEventListener("error", () => {
    notificationImage.hidden = true;
    imageError.hidden = false;
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !imageModal.hidden) closeCurrentImage();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.updateState) refresh();
  });

  refresh();
})();
