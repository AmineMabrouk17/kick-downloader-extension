function getStreamContext() {
  const titleElement = document.querySelector(
    'h1[data-testid="livestream-title"]'
  );

  const usernameElement = document.querySelector(
    '[data-testid="channel-username"]'
  );

  // The title attribute is the cleanest source.
  const title =
    titleElement?.getAttribute("title") ||
    titleElement?.textContent ||
    document.title ||
    "Kick_Stream";

  const username =
    usernameElement?.textContent?.trim() || "Unknown";

  return {
    title: title
      .replace(/\u00a0/g, " ")
      .replace(/\s+/g, " ")
      .trim(),

    username,
    pageUrl: location.href
  };
}

function sendContext() {
  chrome.runtime.sendMessage({
    type: "UPDATE_CONTEXT",
    ...getStreamContext()
  }).catch(() => {});
}

// Initial extraction.
sendContext();

// Observe Kick SPA updates.
let debounceTimer;

const observer = new MutationObserver(() => {
  clearTimeout(debounceTimer);

  debounceTimer = setTimeout(sendContext, 500);
});

observer.observe(document.documentElement, {
  subtree: true,
  childList: true,
  characterData: true,
  attributes: true,
  attributeFilter: ["title"]
});
