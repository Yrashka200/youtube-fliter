const params = new URLSearchParams(window.location.search);
const source = params.get("src");
const image = document.getElementById("notificationImage");
const imageError = document.getElementById("imageError");

async function closeViewer() {
  try {
    const currentTab = await chrome.tabs.getCurrent();
    if (!currentTab || typeof currentTab.id !== "number") {
      throw new Error("Current notification tab could not be identified.");
    }
    await chrome.tabs.remove(currentTab.id);
  } catch (error) {
    console.error("Could not close notification tab:", error);
  }
}

function isAllowedImageSource(value) {
  try {
    const url = new URL(value);
    return (
      url.origin === window.location.origin ||
      url.protocol === "https:" ||
      url.protocol === "http:"
    );
  } catch (error) {
    return false;
  }
}

document.getElementById("closeViewer").addEventListener("click", closeViewer);
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeViewer();
});

image.addEventListener("error", () => {
  image.hidden = true;
  imageError.hidden = false;
});

if (source && isAllowedImageSource(source)) {
  image.alt = params.get("alt") || "Notification image";
  image.src = source;
} else {
  image.hidden = true;
  imageError.hidden = false;
}
