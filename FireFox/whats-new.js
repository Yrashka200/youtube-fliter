function appendMarkdownInline(container, text) {
  const tokenPattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let offset = 0;
  for (const match of text.matchAll(tokenPattern)) {
    const token = match[0];
    const index = match.index;
    if (index > offset) container.appendChild(document.createTextNode(text.slice(offset, index)));

    const element = document.createElement(token.startsWith("**") ? "b" : token.startsWith("*") ? "i" : "code");
    element.textContent = token.startsWith("**")
      ? token.slice(2, -2)
      : token.slice(1, -1);
    container.appendChild(element);
    offset = index + token.length;
  }
  if (offset < text.length) container.appendChild(document.createTextNode(text.slice(offset)));
}

function renderBundledFallback(container, state) {
  const section = document.createElement("section");
  section.className = "entry";
  const body = document.createElement("div");
  body.className = "entry-body";

  const addedHeading = document.createElement("h2");
  addedHeading.textContent = "Added";
  const addedList = document.createElement("ul");
  [
    "Guided first-run setup for configuring filters and creating a profile.",
    "Local YouTube watch-time statistics by day and watched video.",
    "Site font, text size and video-card style controls.",
    "Custom YouTube themes and theme management.",
    "Focus mode with 15-minute, 30-minute, 1-hour and custom durations.",
    "Separate ad blocking for videos, banners, popups and network requests.",
    "Additional YouTube performance optimization options.",
    "Up to 20,000 characters of custom CSS for YouTube.",
    "Settings backups now include profiles and themes.",
    "Firefox-specific What's New page and update/changelog handling."
  ].forEach((text) => {
    const item = document.createElement("li");
    item.textContent = text;
    addedList.appendChild(item);
  });

  const fixedHeading = document.createElement("h2");
  fixedHeading.textContent = "Fixed";
  const fixedList = document.createElement("ul");
  const fixedItem = document.createElement("li");
  fixedItem.textContent = "Improved update notifications and release-note display.";
  fixedList.appendChild(fixedItem);

  body.append(addedHeading, addedList, fixedHeading, fixedList);
  section.appendChild(body);

  const changesTitle = container.querySelector(".changes-title") ||
    Object.assign(document.createElement("h2"), { className: "changes-title", textContent: "Changes" });
  container.replaceChildren(changesTitle, section);

  if (state?.changelogError) {
    const status = document.createElement("div");
    status.className = "status error";
    status.textContent = `Could not load updated release notes. Showing bundled notes. (${state.changelogError})`;
    container.appendChild(status);
  }
}

function renderChangelog(state) {
  const container = document.getElementById("changelog");
  const entries = Array.isArray(state?.allChangelogEntries)
    ? state.allChangelogEntries
    : Array.isArray(state?.changelogEntries)
      ? state.changelogEntries
      : [];
  const releaseVersion = document.getElementById("newVersion").textContent;
  const entry = entries.find((item) => item.version === releaseVersion);
  if (!entry) {
    renderBundledFallback(container, state);
    return;
  }

  const section = document.createElement("section");
  section.className = "entry";
  const body = document.createElement("div");
  body.className = "entry-body";
  let list;
  String(entry.body || "").split(/\r?\n/).forEach((line) => {
    const heading = line.match(/^###\s+(.+)$/);
    const item = line.match(/^\s*[-*]\s+(.+)$/);
    if (heading) {
      list = null;
      const element = document.createElement("h2");
      appendMarkdownInline(element, heading[1]);
      body.appendChild(element);
    } else if (item) {
      if (!list) {
        list = document.createElement("ul");
        body.appendChild(list);
      }
      const element = document.createElement("li");
      appendMarkdownInline(element, item[1]);
      list.appendChild(element);
    } else if (line) {
      list = null;
      if (body.childNodes.length) body.appendChild(document.createElement("br"));
      appendMarkdownInline(body, line);
    } else {
      list = null;
      if (body.childNodes.length) body.appendChild(document.createElement("br"));
    }
  });
  section.append(body);
  container.replaceChildren(container.querySelector(".changes-title"), section);
}

const releaseParams = new URLSearchParams(location.search);
document.getElementById("oldVersion").textContent = releaseParams.get("from") || "Unknown";
document.getElementById("newVersion").textContent =
  releaseParams.get("to") || browser.runtime.getManifest().version;

browser.runtime.sendMessage({ type: "checkForUpdates" }).then(
  renderChangelog,
  (error) => renderChangelog({ changelogError: error.message })
);

